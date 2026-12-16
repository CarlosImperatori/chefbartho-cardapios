"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { preparationCost, mealPrice, costForGrams } from "@/lib/pricing";
import { getProductSynonyms, getPriceFactor, getFixedExpense } from "@/lib/settings";
import {
  readDietWithAI,
  DietReaderError,
  analyzeDiet,
  type DietMeal,
} from "@/lib/diet-reader";
import { computePayment } from "@/lib/payment";
import { sendWhatsApp, sendWhatsAppVia, sendEmail } from "@/lib/notify";
import {
  MEAL_QUANTITIES,
  ADVANCE_METHODS,
  MAX_INSTALLMENTS,
  MACRO_GROUP_VALUES,
  ATTENDANT_MAX_DISCOUNT_PCT,
  ADMIN_MAX_DISCOUNT_PCT,
  PLAN_VALUES,
  planPortions,
} from "@/lib/constants";
import { addIngredientItem, setItemGramsChef, recomputeChefMenu, removeRecipe, setRecipeQtyChef } from "./_chef";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import { writeFile, mkdir, readFile } from "fs/promises";
import path from "path";
import {
  loadPreps,
  isMenuLocked,
  revalidateMenuViews,
  parseGramsByGroup,
  parseGramsByGroupByMeal,
  gramsByGroupForMeal,
  parseGramsByPrep,
  parseExcludedByMeal,
  serializeExcluded,
  parseActiveGroups,
  persistGeneration,
  recomputeTotalsForQuantity,
  recomputeMenuTotals,
  recomputeFromSlots,
  currentSlotQuantities,
  fillDayFromReference,
} from "./_engine";
import { slotKey } from "@/lib/slots";
import { parseMealLabels, mealsFor } from "@/lib/menu";

// ===========================================================================
// Chef Barthô: cardápio único montado por ingredientes + planos de recorrência.
// ===========================================================================

// Cria um cardápio Chef VAZIO (sem geração automática): cliente + veterinário +
// plano. A receita é montada depois adicionando ingredientes.
export async function createChefMenu(formData: FormData): Promise<void> {
  const user = await requireArea("cardapios");
  const clientId = String(formData.get("clientId") ?? "");
  if (!clientId) redirect("/cardapios/novo?erro=cliente");
  const rawPlan = String(formData.get("planType") ?? "QUINZENAL");
  const planType = PLAN_VALUES.includes(rawPlan as never) ? rawPlan : "QUINZENAL";
  const nutritionistId = String(formData.get("nutritionistId") ?? "").trim() || null;
  const deliveryRaw = String(formData.get("deliveryDate") ?? "");
  const fator = await getPriceFactor();
  const despesa = await getFixedExpense();
  const menu = await prisma.menu.create({
    data: {
      clientId,
      createdById: user.id,
      mealType: "ALMOCO",
      planType,
      quantity: planPortions(planType),
      nutritionistId,
      deliveryDate: deliveryRaw ? new Date(deliveryRaw + "T00:00:00") : null,
      status: "RASCUNHO",
      publicToken: randomBytes(24).toString("hex"),
      fixedExpense: despesa,
      priceFactor: fator,
    },
  });
  revalidatePath("/cardapios");
  redirect(`/cardapios/${menu.id}`);
}

// Adiciona um ingrediente a uma receita do cardápio (recipeIndex = qual receita).
export async function addIngredient(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const ingredientId = String(formData.get("ingredientId") ?? "");
  if (!ingredientId) return;
  const grams = Math.floor(Number(String(formData.get("grams") ?? "").replace(",", ".")));
  const recipeIndex = Math.floor(Number(formData.get("recipeIndex") ?? 0));
  await addIngredientItem(
    menuId,
    ingredientId,
    Number.isFinite(grams) && grams > 0 ? grams : 100,
    Number.isFinite(recipeIndex) && recipeIndex >= 0 ? recipeIndex : 0,
  );
  await revalidateMenuViews(menuId);
}

// Remove uma receita inteira do cardápio.
export async function removeRecipeAction(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const recipeIndex = Math.floor(Number(formData.get("recipeIndex") ?? -1));
  if (!Number.isFinite(recipeIndex) || recipeIndex < 0) return;
  await removeRecipe(menuId, recipeIndex);
  await revalidateMenuViews(menuId);
}

// Altera a gramatura de um ingrediente da receita.
export async function setRecipeGrams(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const itemId = String(formData.get("itemId"));
  const grams = Math.floor(Number(String(formData.get("grams") ?? "").replace(",", ".")));
  await setItemGramsChef(menuId, itemId, Number.isFinite(grams) && grams > 0 ? grams : 0);
  await revalidateMenuViews(menuId);
}

// Define o plano (Quinzenal/Mensal/Trimestral): muda o desconto e recalcula.
// A quantidade é por receita (ver setRecipeQtyAction); não é fixada aqui.
export async function setPlan(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const planType = String(formData.get("planType") ?? "");
  if (!PLAN_VALUES.includes(planType as never)) return;
  await prisma.menu.update({ where: { id: menuId }, data: { planType } });
  await recomputeChefMenu(menuId);
  await revalidateMenuViews(menuId);
}

// Define a quantidade de porções de UMA receita.
export async function setRecipeQtyAction(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const recipeIndex = Math.floor(Number(formData.get("recipeIndex")));
  const q = Math.floor(Number(formData.get("quantity")));
  if (!Number.isFinite(recipeIndex) || recipeIndex < 0) return;
  if (!Number.isFinite(q) || q < 0 || q > 99999) return;
  await setRecipeQtyChef(menuId, recipeIndex, q);
  await revalidateMenuViews(menuId);
}

// ADMIN libera (ou volta a bloquear) a edição de um cardápio aprovado.
export async function setEditLock(formData: FormData) {
  const user = await requireArea("cardapios");
  if (user.role !== "ADMIN") return; // só administrador
  const menuId = String(formData.get("menuId"));
  const unlock = formData.get("unlock") === "1";
  await prisma.menu.update({
    where: { id: menuId },
    data: { editUnlocked: unlock },
  });
  await revalidateMenuViews(menuId);
}

export interface ReadSourceState {
  ok?: string;
  error?: string;
}

// Lê o PDF/foto/texto recebido (IA) e gera o cardápio a partir da dieta.
export async function generateFromSource(
  _prev: ReadSourceState,
  formData: FormData,
): Promise<ReadSourceState> {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return { error: "Cardápio aprovado e bloqueado." };

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return { error: "Cardápio não encontrado." };

  // Monta a fonte: texto digitado e/ou arquivo anexado (PDF/imagem).
  const source: { text?: string; base64?: string; mediaType?: string } = {};
  if (menu.sourceText?.trim()) source.text = menu.sourceText;
  if (menu.sourceFile) {
    try {
      const baseDir = process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
      const key = menu.sourceFile.replace(/^\/?uploads\//, "").replace(/^\//, "");
      const buf = await readFile(path.join(baseDir, key));
      source.base64 = buf.toString("base64");
      const ext = path.extname(key).toLowerCase();
      source.mediaType =
        ext === ".pdf"
          ? "application/pdf"
          : ext === ".png"
            ? "image/png"
            : ext === ".webp"
              ? "image/webp"
              : ext === ".jpg" || ext === ".jpeg"
                ? "image/jpeg"
                : undefined;
    } catch {
      /* arquivo indisponível: segue com o texto, se houver */
    }
  }

  let plan;
  try {
    plan = await readDietWithAI(source);
  } catch (e) {
    return {
      error: e instanceof DietReaderError ? e.message : "Falha ao ler a dieta.",
    };
  }

  const allowedMeals = (plan.meals.length ? plan.meals : ["ALMOCO"]) as DietMeal[];
  const preps = await loadPreps();
  const { gramsByGroup, gramsByPrep, groups, preferIds, unregistered } =
    analyzeDiet(plan, preps, await getProductSynonyms(), allowedMeals);

  // Define a refeição (almoço/jantar/ambos), a gramatura por grupo E por
  // preparação (substituições) lidas, e guarda o que foi lido.
  const newMealType = allowedMeals.length > 1 ? "AMBOS" : allowedMeals[0];
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      mealType: newMealType,
      gramsByGroup: JSON.stringify({
        ...parseGramsByGroup(menu.gramsByGroup),
        ...gramsByGroup,
      }),
      gramsByPrep: JSON.stringify(gramsByPrep),
      // Só os grupos pedidos na dieta (os ausentes são excluídos do cardápio).
      activeGroups: JSON.stringify(groups),
      sourceParsed: JSON.stringify(plan),
      sourceWarnings: JSON.stringify(unregistered),
    },
  });

  // Gera o cardápio VARIADO (generateMenu não repete pratos enquanto há opções),
  // priorizando os pratos da dieta e aplicando as gramaturas por grupo.
  await persistGeneration(menuId, undefined, preferIds);
  await revalidateMenuViews(menuId);

  return {
    ok:
      `Cardápio gerado com o que foi encontrado: ${Object.keys(gramsByGroup).length} gramatura(s) ` +
      `por grupo e ${preferIds.length} prato(s) da dieta.` +
      (unregistered.length
        ? ` ${unregistered.length} item(ns) não cadastrado(s) foram desconsiderados (veja os alertas para cadastrar, se quiser).`
        : ""),
  };
}

export async function createAndGenerate(formData: FormData): Promise<void> {
  const user = await requireArea("cardapios");
  const clientId = String(formData.get("clientId") ?? "");
  const mealType = String(formData.get("mealType") ?? "ALMOCO");
  const quantity = Number(formData.get("quantity") ?? 14);
  const sourceText = String(formData.get("sourceText") ?? "").trim();
  const deliveryRaw = String(formData.get("deliveryDate") ?? "");
  // Veterinário é opcional ("" = sem vínculo).
  const nutritionistId = String(formData.get("nutritionistId") ?? "").trim() || null;

  if (!clientId) redirect("/cardapios/novo?erro=cliente");
  if (!MEAL_QUANTITIES.includes(quantity as never)) redirect("/cardapios/novo?erro=quantidade");

  const menu = await prisma.menu.create({
    data: {
      clientId,
      createdById: user.id,
      mealType,
      quantity,
      sourceText,
      nutritionistId,
      deliveryDate: deliveryRaw ? new Date(deliveryRaw + "T00:00:00") : null,
      status: "RASCUNHO",
      publicToken: randomBytes(24).toString("hex"),
    },
  });

  await persistGeneration(menu.id);
  revalidatePath("/cardapios");
  redirect(`/cardapios/${menu.id}`);
}

// Repetir cardápio: cria um NOVO cardápio clonando o conteúdo do atual (pratos,
// quantidades, gramaturas, precificação), já GRAVADO. O novo fica aberto/editável
// (RASCUNHO), com link próprio e SEM aprovação/pagamento — pronto para modificar
// e enviar. O cardápio antigo é mantido intacto.
export async function repeatMenu(formData: FormData) {
  const user = await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { items: true },
  });
  if (!menu) return;

  const novo = await prisma.menu.create({
    data: {
      clientId: menu.clientId,
      createdById: user.id,
      mealType: menu.mealType,
      quantity: menu.quantity,
      status: "RASCUNHO", // aberto para editar
      publicToken: randomBytes(24).toString("hex"), // link novo
      // Precificação e conteúdo clonados
      fixedExpense: menu.fixedExpense,
      priceFactor: menu.priceFactor,
      gramsByGroup: menu.gramsByGroup,
      gramsByPrep: menu.gramsByPrep,
      activeGroups: menu.activeGroups,
      excludedDays: menu.excludedDays,
      slotQuantities: menu.slotQuantities,
      sourceText: menu.sourceText,
      sourceFile: menu.sourceFile,
      sourceParsed: menu.sourceParsed,
      sourceWarnings: menu.sourceWarnings,
      totalCost: menu.totalCost,
      totalPrice: menu.totalPrice,
      // Desconto, aprovação, pagamento e entrega começam ZERADOS (tudo aberto).
      items: {
        create: menu.items.map((it) => ({
          preparationId: it.preparationId,
          dayOfWeek: it.dayOfWeek,
          mealType: it.mealType,
          grams: it.grams,
          costPerMeal: it.costPerMeal,
          pricePerMeal: it.pricePerMeal,
        })),
      },
    },
  });

  revalidatePath("/cardapios");
  redirect(`/cardapios/${novo.id}`);
}

// Troca manualmente o prato de um item do cardápio e recalcula.
export async function swapMenuItem(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const itemId = String(formData.get("itemId"));
  const prepId = String(formData.get("prepId"));

  const prep = await prisma.preparation.findUnique({
    where: { id: prepId },
    include: { ingredients: { include: { ingredient: true } } },
  });
  if (!prep) return;

  const defaultCost = preparationCost(
    prep.ingredients.map((pi) => ({
      amount: pi.grams,
      price: pi.ingredient.price,
      netMeasure: pi.ingredient.netMeasure,
      unit: pi.ingredient.unit,
    })),
  );
  const prepTotal = prep.ingredients.reduce((s, pi) => s + pi.grams, 0);
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const item = await prisma.menuItem.findUnique({
    where: { id: itemId },
    select: { mealType: true },
  });

  // Gramatura: específica da preparação (substituição) > grupo (da refeição) > padrão.
  const gramsByGroup = gramsByGroupForMeal(menu.gramsByGroup, item?.mealType ?? "ALMOCO");
  const gramsByPrep = parseGramsByPrep(menu.gramsByPrep);
  const grams = gramsByPrep[prepId] ?? gramsByGroup[prep.group] ?? prepTotal;
  const cost = costForGrams(defaultCost, prepTotal, grams);

  await prisma.menuItem.update({
    where: { id: itemId },
    data: {
      preparationId: prepId,
      grams,
      costPerMeal: cost,
      pricePerMeal: mealPrice(cost, 0, menu.priceFactor),
    },
  });

  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define a gramatura de UM item da dieta e recalcula custo/preço.
export async function setItemGrams(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const itemId = String(formData.get("itemId"));
  const grams = Number(String(formData.get("grams") ?? "").replace(",", "."));
  if (!Number.isFinite(grams) || grams < 0) return;

  const item = await prisma.menuItem.findUnique({
    where: { id: itemId },
    include: { preparation: { include: { ingredients: { include: { ingredient: true } } } } },
  });
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!item || !menu) return;

  const defaultCost = preparationCost(
    item.preparation.ingredients.map((pi) => ({
      amount: pi.grams,
      price: pi.ingredient.price,
      netMeasure: pi.ingredient.netMeasure,
      unit: pi.ingredient.unit,
    })),
  );
  const prepTotal = item.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
  const cost = costForGrams(defaultCost, prepTotal, grams);

  await prisma.menuItem.update({
    where: { id: itemId },
    data: { grams, costPerMeal: cost, pricePerMeal: mealPrice(cost, 0, menu.priceFactor) },
  });
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define a gramatura da dieta para TODO um grupo (atalho) e recalcula.
export async function setGroupGrams(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;

  // Lê a gramatura por grupo POR refeição (campo grams_<REFEICAO>_<GRUPO>).
  // Cardápios com almoço e jantar têm dois blocos; se um ficar em branco, só o
  // que foi preenchido é aplicado. Vazio = mantém o padrão.
  const meals = mealsFor(menu.mealType);
  const byMeal: Record<string, Record<string, number>> = {};
  for (const meal of meals) {
    const byGroup: Record<string, number> = {};
    for (const g of MACRO_GROUP_VALUES) {
      const raw = String(formData.get(`grams_${meal}_${g}`) ?? "")
        .replace(",", ".")
        .trim();
      if (raw === "") continue;
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) byGroup[g] = n;
    }
    byMeal[meal] = byGroup;
  }

  const items = await prisma.menuItem.findMany({
    where: { menuId },
    include: { preparation: { include: { ingredients: { include: { ingredient: true } } } } },
  });

  await prisma.$transaction([
    prisma.menu.update({
      where: { id: menuId },
      data: { gramsByGroup: JSON.stringify(byMeal) },
    }),
    ...items
      .filter((it) => byMeal[it.mealType]?.[it.preparation.group] != null)
      .map((it) => {
        const grams = byMeal[it.mealType][it.preparation.group];
        const defaultCost = preparationCost(
          it.preparation.ingredients.map((pi) => ({
            amount: pi.grams,
            price: pi.ingredient.price,
            netMeasure: pi.ingredient.netMeasure,
            unit: pi.ingredient.unit,
          })),
        );
        const prepTotal = it.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
        const cost = costForGrams(defaultCost, prepTotal, grams);
        return prisma.menuItem.update({
          where: { id: it.id },
          data: { grams, costPerMeal: cost, pricePerMeal: mealPrice(cost, 0, menu.priceFactor) },
        });
      }),
  ]);
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define a quantidade aprovada (14/28/42) e recalcula os totais.
export async function setMenuQuantity(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  // Aceita as faixas (14/28/42) E quantidade manual (1..999).
  const quantity = Math.floor(Number(formData.get("quantity")));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 999) return;
  await recomputeTotalsForQuantity(menuId, quantity);
  await revalidateMenuViews(menuId);
}

// Define o aumento interno (%) deste cardápio. Fica embutido no preço de cada
// refeição e NUNCA aparece para o cliente (link/PDFs). Recalcula os totais.
export async function setMenuIncrease(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const pct = Number(String(formData.get("increasePct") ?? "").replace(",", "."));
  if (!Number.isFinite(pct) || pct < 0 || pct > 1000) return;
  await prisma.menu.update({
    where: { id: menuId },
    data: { increasePct: Math.round(pct * 100) / 100 },
  });
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define/altera o nutricionista vinculado ao cardápio (opcional, "" = remove).
export async function setMenuNutritionist(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const nutritionistId = String(formData.get("nutritionistId") ?? "").trim() || null;
  await prisma.menu.update({
    where: { id: menuId },
    data: { nutritionistId },
  });
  await revalidateMenuViews(menuId);
}

// Adiciona um item extra a um grupo/dia (cliente pediu algo a mais esporadicamente).
export async function addMenuItem(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const group = String(formData.get("group"));
  const dayOfWeek = Number(formData.get("dayOfWeek"));
  const mealType = String(formData.get("mealType"));
  if (!MACRO_GROUP_VALUES.includes(group as never)) return;

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  // Primeira preparação ativa do grupo (o atendente troca depois pela desejada).
  const prep = await prisma.preparation.findFirst({
    where: { active: true, group },
    include: { ingredients: { include: { ingredient: true } } },
    orderBy: { name: "asc" },
  });
  if (!prep) return; // nenhum prato cadastrado nesse grupo

  const defaultCost = preparationCost(
    prep.ingredients.map((pi) => ({
      amount: pi.grams,
      price: pi.ingredient.price,
      netMeasure: pi.ingredient.netMeasure,
      unit: pi.ingredient.unit,
    })),
  );
  const prepTotal = prep.ingredients.reduce((s, pi) => s + pi.grams, 0);
  const grams =
    parseGramsByPrep(menu.gramsByPrep)[prep.id] ??
    gramsByGroupForMeal(menu.gramsByGroup, mealType)[group] ??
    prepTotal;
  const cost = costForGrams(defaultCost, prepTotal, grams);

  await prisma.menuItem.create({
    data: {
      menuId,
      preparationId: prep.id,
      dayOfWeek,
      mealType,
      grams,
      costPerMeal: cost,
      pricePerMeal: mealPrice(cost, 0, menu.priceFactor),
    },
  });
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Readiciona um GRUPO (categoria) que ficou sem pratos: cria um prato do grupo
// em cada dia/refeição já existente no cardápio. Assim, uma categoria excluída
// pode ser trazida de volta livremente. Sem efeito se não houver preparação
// ativa cadastrada nesse grupo.
export async function addGroup(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const group = String(formData.get("group"));
  if (!MACRO_GROUP_VALUES.includes(group as never)) return;

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const prep = await prisma.preparation.findFirst({
    where: { active: true, group },
    include: { ingredients: { include: { ingredient: true } } },
    orderBy: { name: "asc" },
  });
  if (!prep) return; // nenhum prato cadastrado nesse grupo

  const defaultCost = preparationCost(
    prep.ingredients.map((pi) => ({
      amount: pi.grams,
      price: pi.ingredient.price,
      netMeasure: pi.ingredient.netMeasure,
      unit: pi.ingredient.unit,
    })),
  );
  const prepTotal = prep.ingredients.reduce((s, pi) => s + pi.grams, 0);

  // Slots (dia/refeição) já existentes no cardápio e onde o grupo já está.
  const items = await prisma.menuItem.findMany({
    where: { menuId },
    include: { preparation: { select: { group: true } } },
  });
  const slots = new Map<string, { dayOfWeek: number; mealType: string }>();
  const hasGroup = new Set<string>();
  for (const it of items) {
    const key = `${it.dayOfWeek}-${it.mealType}`;
    slots.set(key, { dayOfWeek: it.dayOfWeek, mealType: it.mealType });
    if (it.preparation.group === group) hasGroup.add(key);
  }

  const toCreate = [...slots.entries()]
    .filter(([key]) => !hasGroup.has(key))
    .map(([, slot]) => {
      const grams =
        gramsByGroupForMeal(menu.gramsByGroup, slot.mealType)[group] ?? prepTotal;
      const cost = costForGrams(defaultCost, prepTotal, grams);
      return {
        menuId,
        preparationId: prep.id,
        dayOfWeek: slot.dayOfWeek,
        mealType: slot.mealType,
        grams,
        costPerMeal: cost,
        pricePerMeal: mealPrice(cost, 0, menu.priceFactor),
      };
    });
  if (toCreate.length > 0) await prisma.menuItem.createMany({ data: toCreate });

  // Garante que o grupo volte a ser considerado na regeneração.
  const active = parseActiveGroups(menu.activeGroups);
  if (active.length > 0 && !active.includes(group)) {
    await prisma.menu.update({
      where: { id: menuId },
      data: { activeGroups: JSON.stringify([...active, group]) },
    });
  }

  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Adiciona a OUTRA refeição a um cardápio que tinha só almoço OU só jantar:
// muda para "ambos" e espelha os pratos da refeição existente na nova (o
// atendente ajusta depois). Sem efeito se já for "ambos".
export async function addMeal(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const meal = String(formData.get("meal")); // refeição a ADICIONAR
  if (meal !== "ALMOCO" && meal !== "JANTAR") return;

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu || menu.mealType === "AMBOS" || menu.mealType === meal) return;

  // Espelha os itens da refeição atual na nova (não duplica se já houver).
  const already = await prisma.menuItem.count({ where: { menuId, mealType: meal } });
  const items =
    already > 0
      ? []
      : await prisma.menuItem.findMany({ where: { menuId, mealType: menu.mealType } });

  await prisma.$transaction([
    prisma.menu.update({ where: { id: menuId }, data: { mealType: "AMBOS" } }),
    ...items.map((it) =>
      prisma.menuItem.create({
        data: {
          menuId,
          preparationId: it.preparationId,
          dayOfWeek: it.dayOfWeek,
          mealType: meal,
          grams: it.grams,
          costPerMeal: it.costPerMeal,
          pricePerMeal: it.pricePerMeal,
        },
      }),
    ),
  ]);
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define (ou limpa) o título customizado de uma refeição (ALMOCO/JANTAR).
export async function setMealLabel(menuId: string, meal: string, label: string) {
  await requireArea("cardapios");
  if (await isMenuLocked(menuId)) return;
  if (meal !== "ALMOCO" && meal !== "JANTAR") return;
  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    select: { mealLabels: true },
  });
  if (!menu) return;
  const labels = parseMealLabels(menu.mealLabels);
  const clean = label.trim().slice(0, 40);
  if (clean) labels[meal] = clean;
  else delete labels[meal];
  await prisma.menu.update({
    where: { id: menuId },
    data: { mealLabels: JSON.stringify(labels) },
  });
  await revalidateMenuViews(menuId);
}

// Refeições-alvo de excluir/voltar dia: uma refeição específica (almoço OU
// jantar) quando informada; senão todas as refeições do cardápio.
function targetMeals(menuMealType: string, mealRaw: string): ("ALMOCO" | "JANTAR")[] {
  if (mealRaw === "ALMOCO" || mealRaw === "JANTAR") return [mealRaw];
  return mealsFor(menuMealType);
}

// Exclui um dia da semana de UMA refeição (por ex.: tira a segunda só do almoço,
// mantendo o jantar). Remove os itens daquele dia/refeição e marca o dia como
// excluído para aquela refeição (não volta ao regenerar).
export async function excludeDay(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const day = Number(formData.get("dayOfWeek"));
  if (!Number.isInteger(day) || day < 0 || day > 6) return;

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;

  const meals = targetMeals(menu.mealType, String(formData.get("mealType") ?? ""));
  const excluded = parseExcludedByMeal(menu.excludedDays);
  for (const m of meals) {
    excluded[m] = [...new Set([...excluded[m], day])];
    await prisma.menuItem.deleteMany({ where: { menuId, dayOfWeek: day, mealType: m } });
  }
  await prisma.menu.update({
    where: { id: menuId },
    data: { excludedDays: serializeExcluded(excluded) },
  });
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Adiciona (ou volta) um dia da semana a UMA refeição: tira da lista de excluídos
// daquela refeição e preenche com os mesmos pratos e quantidade de outro dia. Se
// não houver dia de referência, volta vazio (use "+ adicionar" na grade).
export async function addDay(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const day = Number(formData.get("dayOfWeek"));
  if (!Number.isInteger(day) || day < 0 || day > 6) return;
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;

  const meals = targetMeals(menu.mealType, String(formData.get("mealType") ?? ""));
  const excluded = parseExcludedByMeal(menu.excludedDays);
  for (const m of meals) {
    excluded[m] = excluded[m].filter((d) => d !== day);
  }
  await prisma.menu.update({
    where: { id: menuId },
    data: { excludedDays: serializeExcluded(excluded) },
  });
  for (const m of meals) {
    await fillDayFromReference(menuId, day, m);
  }
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Remove um item do cardápio.
export async function removeMenuItem(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const itemId = String(formData.get("itemId"));
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  await prisma.menuItem.delete({ where: { id: itemId } });
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

// Define a quantidade de marmitas de UM dia/refeição (slot). Semeia as demais
// com a distribuição atual e recalcula o total (soma) e os valores.
export async function setSlotQuantity(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const day = Number(formData.get("dayOfWeek"));
  const meal = String(formData.get("mealType"));
  const qty = Math.floor(Number(formData.get("quantity")));
  if (!Number.isInteger(day) || day < 0 || day > 6) return;
  if (!Number.isFinite(qty) || qty < 0 || qty > 999) return;

  const map = await currentSlotQuantities(menuId);
  map[slotKey(day, meal)] = qty;
  await recomputeFromSlots(menuId, map);
  await revalidateMenuViews(menuId);
}

// Reabre um cardápio aprovado para CORREÇÃO (ex.: cliente escolheu a quantidade
// errada) e nova aprovação: destrava, volta para "Enviado" e limpa a aprovação
// anterior. Só ADMIN (mesma política do bloqueio).
export async function reopenForCorrection(formData: FormData) {
  const user = await requireArea("cardapios");
  if (user.role !== "ADMIN") return;
  const menuId = String(formData.get("menuId"));
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      status: "ENVIADO",
      editUnlocked: true, // libera a edição para corrigir
      clientAction: null,
      clientActionAt: null,
      clientActionSeen: true,
      clientNote: "",
      viewedAt: null,
      approvedByName: "",
      approvedAt: null,
    },
  });
  await revalidateMenuViews(menuId);
  revalidatePath("/cardapios");
}

// Reabre um cardápio REPROVADO pelo cliente para correção e novo envio: volta
// para "Rascunho" e limpa a reprovação/nota do cliente e o estado de
// visualização. Diferente de reabrir um APROVADO, não é destrutivo — fica
// disponível para quem tem acesso a Cardápios (atendente), não só ADMIN.
export async function reopenRejected(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    select: { status: true },
  });
  if (!menu || menu.status !== "REPROVADO") return;
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      status: "RASCUNHO",
      clientAction: null,
      clientActionAt: null,
      clientActionSeen: true,
      clientNote: "",
      viewedAt: null,
    },
  });
  await revalidateMenuViews(menuId);
  revalidatePath("/cardapios");
  revalidatePath(`/cardapios/${menuId}`);
}

// Exclui um cardápio (e itens/pagamento via cascade). Só ADMIN.
export async function deleteMenu(formData: FormData) {
  const user = await requireArea("cardapios");
  if (user.role !== "ADMIN") return; // exclusão é destrutiva — só administrador
  const menuId = String(formData.get("menuId"));
  await prisma.menu.delete({ where: { id: menuId } });
  revalidatePath("/cardapios");
}

// Garante que o cardápio tenha um link público (gera token se faltar).
export async function ensurePublicLink(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (menu && !menu.publicToken) {
    await prisma.menu.update({
      where: { id: menuId },
      data: { publicToken: randomBytes(24).toString("hex") },
    });
    revalidatePath(`/cardapios/${menuId}`);
  }
}

export async function regenerate(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;

  // Preserva a gramatura da dieta já digitada (por dia/refeição/grupo) ao re-sortear.
  const existing = await prisma.menuItem.findMany({
    where: { menuId },
    include: { preparation: { select: { group: true } } },
  });
  const preserveGrams: Record<string, number> = {};
  for (const it of existing) {
    if (it.grams > 0) {
      preserveGrams[`${it.dayOfWeek}-${it.mealType}-${it.preparation.group}`] = it.grams;
    }
  }

  await persistGeneration(menuId, preserveGrams);
  // Regenerar = nova versão: novo link público e zera a ação do cliente,
  // voltando para rascunho para que ele possa aprovar/alterar/reprovar de novo.
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      publicToken: randomBytes(24).toString("hex"),
      status: "RASCUNHO",
      clientNote: "",
      clientAction: null,
      clientActionAt: null,
      clientActionSeen: true,
      editUnlocked: false,
    },
  });
  await revalidateMenuViews(menuId);
  revalidatePath("/cardapios");
}

// Refazer: MANTÉM os pratos atuais (o que o cliente gostou) e só recalcula os
// custos/totais, PRESERVANDO as gramaturas já digitadas em cada prato. Só usa a
// gramatura por grupo/preparação quando o prato ainda não tem gramatura própria.
export async function refazerCardapio(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;

  const byGroupByMeal = parseGramsByGroupByMeal(menu.gramsByGroup);
  const byPrep = parseGramsByPrep(menu.gramsByPrep);
  // Aplica a precificação ATUAL (configuração global) ao refazer.
  const fator = await getPriceFactor();
  const despesa = await getFixedExpense();
  const items = await prisma.menuItem.findMany({
    where: { menuId },
    include: {
      preparation: { include: { ingredients: { include: { ingredient: true } } } },
    },
  });

  const ops = items.map((it) => {
    const defaultCost = preparationCost(
      it.preparation.ingredients.map((pi) => ({
        amount: pi.grams,
        price: pi.ingredient.price,
        netMeasure: pi.ingredient.netMeasure,
        unit: pi.ingredient.unit,
      })),
    );
    const prepTotal = it.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
    // A gramatura DIGITADA no prato (item.grams) tem prioridade e é preservada.
    // Só cai para a da preparação/grupo/padrão quando o item não tem gramatura.
    const byGroup =
      it.mealType === "JANTAR" ? byGroupByMeal.JANTAR : byGroupByMeal.ALMOCO;
    const grams =
      it.grams > 0
        ? it.grams
        : (byPrep[it.preparationId] ?? byGroup[it.preparation.group] ?? prepTotal);
    const cost = costForGrams(defaultCost, prepTotal, grams);
    return prisma.menuItem.update({
      where: { id: it.id },
      data: {
        grams,
        costPerMeal: cost,
        pricePerMeal: mealPrice(cost, 0, fator),
      },
    });
  });

  // Atualiza o snapshot de precificação do cardápio antes de recalcular os totais.
  const updatePricing = prisma.menu.update({
    where: { id: menuId },
    data: { fixedExpense: despesa, priceFactor: fator },
  });

  await prisma.$transaction([...ops, updatePricing]);
  await recomputeMenuTotals(menuId);
  await revalidateMenuViews(menuId);
}

export async function setStatus(formData: FormData) {
  const user = await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return; // aprovado e bloqueado: só ADMIN libera antes
  const status = String(formData.get("status"));
  // Ao aprovar manualmente, registra QUEM autorizou (atendente) + data/hora e
  // volta a bloquear a edição (precisa de ADMIN para liberar).
  const menu = await prisma.menu.update({
    where: { id: menuId },
    data: {
      status,
      ...(status === "APROVADO"
        ? { editUnlocked: false, approvedByName: user.name, approvedAt: new Date() }
        : {}),
    },
  });
  // Após a 1ª compra aprovada, o cliente deixa de exigir o sinal de 20% (só 1ª compra).
  if (status === "APROVADO") {
    await prisma.client.update({
      where: { id: menu.clientId },
      data: { firstPurchase: false },
    });
  }
  await revalidateMenuViews(menuId);
  revalidatePath("/cardapios");
}

// Define (ou limpa) o nome do cliente só para ESTA dieta (não altera o cadastro).
// name vazio = volta a usar o nome do cadastro (client.name).
export async function setClientName(menuId: string, name: string) {
  await requireArea("cardapios");
  if (await isMenuLocked(menuId)) return;
  await prisma.menu.update({
    where: { id: menuId },
    data: { clientNameOverride: String(name ?? "").trim().slice(0, 120) },
  });
  await revalidateMenuViews(menuId);
}

// Observação interna (para a produção). Aparece só na ficha de produção (PDF sem
// valores), nunca no link do cliente. Editável mesmo com o cardápio aprovado.
export async function setInternalNote(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const note = String(formData.get("internalNote") ?? "").trim().slice(0, 2000);
  await prisma.menu.update({
    where: { id: menuId },
    data: { internalNote: note },
  });
  revalidatePath(`/cardapios/${menuId}`);
  revalidatePath(`/ficha/${menuId}`);
}

// Edita o texto digitado do cardápio recebido do cliente.
export async function updateSourceText(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const sourceText = String(formData.get("sourceText") ?? "");
  await prisma.menu.update({ where: { id: menuId }, data: { sourceText } });
  revalidatePath(`/cardapios/${menuId}`);
}

// Recalcula e persiste os valores do pagamento a partir do desconto negociado
// AUTORIZADO no cardápio (usado ao mudar/aprovar/recusar o desconto).
async function recomputePaymentTotals(menuId: string) {
  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { payment: true },
  });
  if (!menu || !menu.payment) return;
  const p = menu.payment;
  const breakdown = computePayment({
    subtotal: menu.totalPrice,
    isFirstPurchase: p.isFirstPurchase,
    fullPrepaid: p.fullPrepaid,
    mainMethod: p.mainMethod,
    advanceMethod: p.advanceMethod,
    installments: p.installments,
    negotiatedPct: menu.negotiatedPct,
  });
  await prisma.payment.update({
    where: { menuId },
    data: {
      subtotal: menu.totalPrice,
      discountValue: breakdown.discountValue,
      negotiatedPct: breakdown.negotiatedPct,
      total: breakdown.total,
      signalPct: breakdown.signalPct,
      payNow: breakdown.payNow,
      payOnDelivery: breakdown.payOnDelivery,
    },
  });
}

// Define o desconto negociado do cardápio conforme o perfil do usuário:
//  - ADMIN aplica direto, até o teto de administrador.
//  - demais perfis aplicam até 5%; acima disso é registrado como SOLICITAÇÃO
//    para o administrador aprovar (autorização).
export async function setNegotiatedDiscount(formData: FormData) {
  const user = await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const desired = Math.max(0, Number(formData.get("negotiatedPct") ?? 0) || 0);

  let negotiatedPct: number;
  let discountRequestedPct: number;
  if (user.role === "ADMIN") {
    negotiatedPct = Math.min(desired, ADMIN_MAX_DISCOUNT_PCT);
    discountRequestedPct = 0;
  } else {
    negotiatedPct = Math.min(desired, ATTENDANT_MAX_DISCOUNT_PCT);
    discountRequestedPct =
      desired > ATTENDANT_MAX_DISCOUNT_PCT ? Math.min(desired, ADMIN_MAX_DISCOUNT_PCT) : 0;
  }

  await prisma.menu.update({
    where: { id: menuId },
    data: { negotiatedPct, discountRequestedPct },
  });
  await recomputePaymentTotals(menuId);
  revalidatePath(`/cardapios/${menuId}`);
}

// ADMIN aprova o desconto solicitado pelo atendente (aplica o % pedido).
export async function approveDiscount(formData: FormData) {
  const user = await requireArea("cardapios");
  if (user.role !== "ADMIN") return;
  const menuId = String(formData.get("menuId"));
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu || menu.discountRequestedPct <= 0) return;
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      negotiatedPct: Math.min(menu.discountRequestedPct, ADMIN_MAX_DISCOUNT_PCT),
      discountRequestedPct: 0,
    },
  });
  await recomputePaymentTotals(menuId);
  revalidatePath(`/cardapios/${menuId}`);
}

// ADMIN recusa o desconto solicitado (mantém o que já estava aplicado).
export async function rejectDiscount(formData: FormData) {
  const user = await requireArea("cardapios");
  if (user.role !== "ADMIN") return;
  const menuId = String(formData.get("menuId"));
  await prisma.menu.update({
    where: { id: menuId },
    data: { discountRequestedPct: 0 },
  });
  revalidatePath(`/cardapios/${menuId}`);
}

// Salva/atualiza o plano de pagamento do cardápio (Fase 2). O desconto negociado
// é definido à parte (setNegotiatedDiscount) e lido do cardápio.
export async function savePayment(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const mainMethod = String(formData.get("mainMethod") ?? "PIX");
  let advanceMethod = String(formData.get("advanceMethod") ?? "PIX");
  const fullPrepaid = formData.get("fullPrepaid") === "on";
  const installments = Number(formData.get("installments") ?? 1);
  // Flag de primeira compra decidido pelo atendente neste cardápio.
  const firstPurchase = formData.get("firstPurchase") === "on";

  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { client: true },
  });
  if (!menu) return;

  // o método antecipado precisa ser PIX ou crédito
  if (!ADVANCE_METHODS.includes(advanceMethod as never)) advanceMethod = "PIX";

  const breakdown = computePayment({
    subtotal: menu.totalPrice,
    isFirstPurchase: firstPurchase,
    fullPrepaid,
    mainMethod,
    advanceMethod,
    installments: Math.min(Math.max(1, installments), MAX_INSTALLMENTS),
    negotiatedPct: menu.negotiatedPct,
  });

  // Mantém o flag do cliente em sincronia com a decisão do atendente.
  if (menu.client.firstPurchase !== firstPurchase) {
    await prisma.client.update({
      where: { id: menu.clientId },
      data: { firstPurchase },
    });
  }

  const data = {
    mainMethod,
    advanceMethod,
    fullPrepaid,
    isFirstPurchase: firstPurchase,
    installments: breakdown.installments,
    subtotal: menu.totalPrice,
    discountValue: breakdown.discountValue,
    negotiatedPct: breakdown.negotiatedPct,
    total: breakdown.total,
    signalPct: breakdown.signalPct,
    payNow: breakdown.payNow,
    payOnDelivery: breakdown.payOnDelivery,
  };

  await prisma.payment.upsert({
    where: { menuId },
    update: data,
    create: { menuId, ...data },
  });
  revalidatePath(`/cardapios/${menuId}`);
}

// Upload do PDF/foto do cardápio recebido do cliente.
const ALLOWED_UPLOAD = new Map<string, string>([
  ["application/pdf", "pdf"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export interface UploadState {
  error?: string;
  ok?: boolean;
}

export async function uploadSourceFile(
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Selecione um arquivo." };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { error: "Arquivo muito grande (máx. 10 MB)." };
  }
  const ext = ALLOWED_UPLOAD.get(file.type);
  if (!ext) {
    return { error: "Formato inválido. Aceitos: PDF, JPG, PNG, WEBP." };
  }

  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return { error: "Cardápio não encontrado." };

  // UPLOADS_DIR aponta para um diretório persistente (disco do servidor em produção).
  const baseDir = process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
  const dir = path.join(baseDir, "menus");
  await mkdir(dir, { recursive: true });
  const fileName = `${menuId}-${randomBytes(6).toString("hex")}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, fileName), buffer);

  // Guarda a chave relativa; o arquivo é servido pela rota /api/files/...
  await prisma.menu.update({
    where: { id: menuId },
    data: { sourceFile: `menus/${fileName}` },
  });
  revalidatePath(`/cardapios/${menuId}`);
  return { ok: true };
}

// Envia o link de aprovação ao cliente por WhatsApp (ChatPro) ou e-mail.
export interface SendState {
  error?: string;
  ok?: string;
}

export async function sendApprovalLink(
  _prev: SendState,
  formData: FormData,
): Promise<SendState> {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const channel = String(formData.get("channel")); // "whatsapp" | "email"

  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { client: true },
  });
  if (!menu) return { error: "Cardápio não encontrado." };

  let token = menu.publicToken;
  if (!token) {
    token = randomBytes(24).toString("hex");
    await prisma.menu.update({ where: { id: menuId }, data: { publicToken: token } });
  }

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const link = `${appUrl}/aprovar/${token}`;
  const firstName = menu.client.name.split(" ")[0];

  try {
    if (channel === "whatsapp") {
      if (!menu.client.phone) return { error: "Cliente sem telefone cadastrado." };
      await sendWhatsApp(
        menu.client.phone,
        `Olá, ${firstName}! 🍽️ Seu cardápio da *Chef Barthô* está pronto. ` +
          `Veja, escolha a quantidade e aprove pelo link: ${link}`,
      );
    } else if (channel === "email") {
      if (!menu.client.email) return { error: "Cliente sem e-mail cadastrado." };
      await sendEmail({
        to: menu.client.email,
        subject: "Seu cardápio da Chef Barthô",
        html:
          `<p>Olá, ${firstName}!</p>` +
          `<p>Seu cardápio personalizado está pronto. Clique abaixo para ver, escolher a quantidade e aprovar:</p>` +
          `<p><a href="${link}" style="background:#059669;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Ver meu cardápio</a></p>` +
          `<p>Ou copie o link: ${link}</p>`,
      });
    } else {
      return { error: "Canal inválido." };
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha no envio." };
  }

  // Ao enviar o link, reabre o cardápio para o cliente decidir de novo
  // (aprovar / reprovar / solicitar alteração), limpando ação anterior.
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      status: "ENVIADO",
      clientAction: null,
      clientActionAt: null,
      clientActionSeen: true,
      clientNote: "",
    },
  });
  revalidatePath(`/cardapios/${menuId}`);
  return { ok: channel === "whatsapp" ? "Enviado por WhatsApp." : "Enviado por e-mail." };
}

// Envia uma mensagem de WhatsApp (o link do cardápio já vem preenchido, mas pode
// ser qualquer texto) escolhendo o canal: "oficial" (Cloud API) ou "naooficial"
// (ChatPro). Opcionalmente marca o cardápio como ENVIADO.
export async function sendWhatsAppMessage(
  _prev: SendState,
  formData: FormData,
): Promise<SendState> {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  const channel = String(formData.get("channel")); // "oficial" | "naooficial"
  const message = String(formData.get("message") ?? "").trim();
  const markSent = formData.get("markSent") === "on";
  if (!message) return { error: "Escreva a mensagem." };

  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { client: true },
  });
  if (!menu) return { error: "Cardápio não encontrado." };
  if (!menu.client.phone) return { error: "Cliente sem telefone cadastrado." };

  try {
    await sendWhatsAppVia(channel, menu.client.phone, message);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha no envio." };
  }

  if (markSent) {
    await prisma.menu.update({
      where: { id: menuId },
      data: {
        status: "ENVIADO",
        clientAction: null,
        clientActionAt: null,
        clientActionSeen: true,
        clientNote: "",
      },
    });
  }
  revalidatePath(`/cardapios/${menuId}`);
  const canal = channel === "oficial" ? "WhatsApp oficial" : "WhatsApp (ChatPro)";
  return { ok: `Enviado pelo ${canal}.` };
}


// Atualiza data de entrega (somente atendente/admin — cliente não acessa esta ação)
export async function setDeliveryDate(formData: FormData) {
  await requireArea("cardapios");
  const menuId = String(formData.get("menuId"));
  if (await isMenuLocked(menuId)) return;
  const deliveryRaw = String(formData.get("deliveryDate") ?? "");
  await prisma.menu.update({
    where: { id: menuId },
    data: { deliveryDate: deliveryRaw ? new Date(deliveryRaw + "T00:00:00") : null },
  });
  await revalidateMenuViews(menuId);
}
