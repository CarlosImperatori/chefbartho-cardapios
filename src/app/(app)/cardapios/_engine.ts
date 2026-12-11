import "server-only";
import { prisma } from "@/lib/prisma";
import {
  preparationCost,
  mealPrice,
  costForGrams,
  effectiveFactor,
} from "@/lib/pricing";
import { getFixedExpense, getPriceFactor, getDefaultGramsByGroup } from "@/lib/settings";
import { generateMenu, mealsFor, type PrepForGen, type ClientFilters } from "@/lib/menu";
import { computeSlotPricing, parseSlotQuantities, slotKey } from "@/lib/slots";
import { revalidatePath } from "next/cache";

// ===========================================================================
// Motor do cardápio (NÃO é "use server"): helpers de geração, preço, bloqueio
// e revalidação usados pelas server actions. Mantido separado para deixar as
// ações enxutas e facilitar ajustes na lógica.
// ===========================================================================

// Carrega preparações ativas já com custo/preço por porção calculados.
export async function loadPreps(): Promise<PrepForGen[]> {
  const preps = await prisma.preparation.findMany({
    where: { active: true },
    include: { ingredients: { include: { ingredient: true } } },
  });
  return preps.map((p) => {
    const cost = preparationCost(
      p.ingredients.map((pi) => ({
        amount: pi.grams,
        unit: pi.ingredient.unit,
        price: pi.ingredient.price,
        netMeasure: pi.ingredient.netMeasure,
      })),
    );
    const totalGrams = p.ingredients.reduce((s, pi) => s + pi.grams, 0);
    return {
      id: p.id,
      product: p.product,
      name: p.name,
      group: p.group,
      containsGluten: p.containsGluten,
      containsLactose: p.containsLactose,
      cost,
      price: cost, // a margem é global (aplicada no total do cardápio)
      totalGrams,
      ingredientNames: p.ingredients.map((pi) => pi.ingredient.name),
    };
  });
}

// Cardápio aprovado fica bloqueado para edição (só ADMIN libera). True = não pode editar.
export async function isMenuLocked(menuId: string): Promise<boolean> {
  const m = await prisma.menu.findUnique({
    where: { id: menuId },
    select: { status: true, editUnlocked: true },
  });
  return !!m && m.status === "APROVADO" && !m.editUnlocked;
}

// Revalida as telas que exibem o conteúdo do cardápio: detalhe, ficha (PDF) e link.
export async function revalidateMenuViews(menuId: string) {
  const m = await prisma.menu.findUnique({
    where: { id: menuId },
    select: { publicToken: true },
  });
  revalidatePath(`/cardapios/${menuId}`);
  revalidatePath(`/ficha/${menuId}`);
  if (m?.publicToken) revalidatePath(`/aprovar/${m.publicToken}`);
}

// Gramatura da dieta por grupo (JSON salvo no cardápio). Vazio = padrão da preparação.
export function parseGramsByGroup(json: string): Record<string, number> {
  try {
    const obj = JSON.parse(json || "{}");
    const out: Record<string, number> = {};
    for (const k of Object.keys(obj)) {
      const n = Number(obj[k]);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

// Gramatura por grupo POR refeição. Aceita o formato antigo (flat = vale para as
// duas refeições) e o novo ({"ALMOCO":{...},"JANTAR":{...}}).
export function parseGramsByGroupByMeal(json: string): {
  ALMOCO: Record<string, number>;
  JANTAR: Record<string, number>;
} {
  let obj: unknown = {};
  try {
    obj = JSON.parse(json || "{}");
  } catch {
    obj = {};
  }
  const clean = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) out[k] = n;
      }
    }
    return out;
  };
  if (obj && typeof obj === "object" && ("ALMOCO" in obj || "JANTAR" in obj)) {
    const o = obj as Record<string, unknown>;
    return { ALMOCO: clean(o.ALMOCO), JANTAR: clean(o.JANTAR) };
  }
  const flat = clean(obj); // formato antigo: mesma gramatura p/ as duas refeições
  return { ALMOCO: flat, JANTAR: flat };
}

export function gramsByGroupForMeal(json: string, meal: string): Record<string, number> {
  const bm = parseGramsByGroupByMeal(json);
  return meal === "JANTAR" ? bm.JANTAR : bm.ALMOCO;
}

// Gramatura por preparação (substituições com gramatura própria). Vazio = usa o grupo.
export function parseGramsByPrep(json: string): Record<string, number> {
  return parseGramsByGroup(json); // mesmo formato chave->numero
}

// Grupos macro ativos no cardápio (JSON array). Vazio = todos os grupos.
export function parseActiveGroups(json: string): string[] {
  try {
    const arr = JSON.parse(json || "[]");
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

// Dias da semana excluídos (JSON array 0=Dom..6=Sáb). Vazio = todos os dias.
// Compatível com o formato ANTIGO (array = mesmos dias para as duas refeições).
export function parseExcludedDays(json: string): number[] {
  try {
    const arr = JSON.parse(json || "[]");
    if (!Array.isArray(arr)) return [];
    return arr.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  } catch {
    return [];
  }
}

export type ExcludedByMeal = { ALMOCO: number[]; JANTAR: number[] };

function cleanDays(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
}

// Dias excluídos POR refeição. Aceita o formato antigo (array = ambas as
// refeições) e o novo ({"ALMOCO":[...],"JANTAR":[...]}).
export function parseExcludedByMeal(json: string): ExcludedByMeal {
  try {
    const v = JSON.parse(json || "{}");
    if (Array.isArray(v)) {
      const days = cleanDays(v);
      return { ALMOCO: [...days], JANTAR: [...days] };
    }
    return { ALMOCO: cleanDays(v?.ALMOCO), JANTAR: cleanDays(v?.JANTAR) };
  } catch {
    return { ALMOCO: [], JANTAR: [] };
  }
}

export function excludedForMeal(json: string, meal: string): number[] {
  const e = parseExcludedByMeal(json);
  return meal === "JANTAR" ? e.JANTAR : e.ALMOCO;
}

export function serializeExcluded(e: ExcludedByMeal): string {
  const norm = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);
  return JSON.stringify({ ALMOCO: norm(e.ALMOCO), JANTAR: norm(e.JANTAR) });
}

export function clientFilters(c: {
  celiac: boolean;
  lactoseFree: boolean;
  restrictions: string;
}): ClientFilters {
  return { celiac: c.celiac, lactoseFree: c.lactoseFree, restrictions: c.restrictions };
}

// Gera (re-sorteia) os pratos do cardápio e grava itens + totais.
export async function persistGeneration(
  menuId: string,
  // Gramatura digitada a preservar entre regenerações, por slot `dia-refeicao-grupo`.
  preserveGrams?: Record<string, number>,
  // Preparações a priorizar (ex.: lidas da dieta) — entram primeiro na rotação.
  preferIds?: string[],
) {
  const menu = await prisma.menu.findUnique({
    where: { id: menuId },
    include: { client: true },
  });
  if (!menu) return;

  let preps = await loadPreps();
  // Prioriza as preparações da dieta (a rotação do generateMenu começa por elas),
  // mas mantém as demais para garantir VARIEDADE (sem repetir pratos nos dias).
  if (preferIds?.length) {
    const pref = new Set(preferIds);
    preps = [...preps].sort(
      (a, b) => (pref.has(b.id) ? 1 : 0) - (pref.has(a.id) ? 1 : 0),
    );
  }
  const result = generateMenu(
    preps,
    clientFilters(menu.client),
    menu.mealType,
    parseActiveGroups(menu.activeGroups),
    parseExcludedByMeal(menu.excludedDays),
  );

  // Precificação: (insumos da refeição + despesa fixa) ÷ fator. Snapshot no cardápio.
  const fator = await getPriceFactor();
  const despesa = await getFixedExpense();
  // Fator efetivo com o aumento interno embutido (não aparece ao cliente).
  const effFator = effectiveFactor(fator, menu.increasePct);
  const gramsByGroupByMeal = parseGramsByGroupByMeal(menu.gramsByGroup);
  const gramsByPrep = parseGramsByPrep(menu.gramsByPrep);
  // Gramatura padrão por grupo (configuração global) — usada quando não há
  // gramatura própria/da dieta.
  const defaultGrams = await getDefaultGramsByGroup();

  // Gramatura do item: preserva a digitada (por slot); senão a da preparação
  // (substituição com gramatura própria); senão a do grupo (dieta, por refeição);
  // senão a gramatura padrão configurada; senão o padrão da preparação.
  const itemsData = result.items.map((i) => {
    const slotKey = `${i.dayOfWeek}-${i.mealType}-${i.group}`;
    const gramsByGroup =
      i.mealType === "JANTAR" ? gramsByGroupByMeal.JANTAR : gramsByGroupByMeal.ALMOCO;
    const grams =
      preserveGrams?.[slotKey] ??
      gramsByPrep[i.preparationId] ??
      gramsByGroup[i.group] ??
      defaultGrams[i.group] ??
      i.totalGrams;
    const cost = costForGrams(i.cost, i.totalGrams, grams);
    return {
      menuId,
      preparationId: i.preparationId,
      dayOfWeek: i.dayOfWeek,
      mealType: i.mealType,
      grams,
      costPerMeal: cost,
      pricePerMeal: mealPrice(cost, 0, effFator),
    };
  });

  // Total SEMPRE pela soma dos slots (dia/refeição): preço de cada marmita do dia
  // × quantidade do dia, com o desconto por volume no total. Quando não há
  // quantidades por dia definidas, a quantidade é distribuída igualmente entre os
  // dias (em inteiros). Assim o total bate exatamente com o detalhamento por dia.
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  const p = computeSlotPricing(itemsData, slotMap, despesa, effFator, menu.quantity);
  const totalCost = p.totalCost;
  const totalPrice = p.total;

  await prisma.$transaction([
    prisma.menuItem.deleteMany({ where: { menuId } }),
    prisma.menuItem.createMany({ data: itemsData }),
    prisma.menu.update({
      where: { id: menuId },
      data: { totalCost, totalPrice, fixedExpense: despesa, priceFactor: fator },
    }),
  ]);
}

// Recalcula os totais ao mudar a quantidade (sem re-sortear os pratos). Zera as
// quantidades por slot (volta à distribuição uniforme da faixa escolhida).
export async function recomputeTotalsForQuantity(menuId: string, quantity: number) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  // Zera o modo por slot: a nova quantidade é distribuída igualmente entre os
  // dias (inteiros) e o total segue a soma dos slots.
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  const p = computeSlotPricing(items, {}, menu.fixedExpense, effFator, quantity);
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      quantity,
      slotQuantities: "{}",
      totalPrice: p.total,
      totalCost: p.totalCost,
    },
  });
}

// Recalcula os totais preservando o modo atual: se há quantidades por slot,
// recalcula pela soma dos slots; senão, mantém o modelo por média × quantidade.
// Usado após adicionar/remover pratos ou excluir dia (não zera o modo por slot).
export async function recomputeMenuTotals(menuId: string) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  const hasExplicit = Object.keys(slotMap).length > 0;
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  const p = computeSlotPricing(items, slotMap, menu.fixedExpense, effFator, menu.quantity);
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      // No modo por slot a quantidade é a soma dos dias; no modo por faixa
      // (sem slots) mantém a quantidade escolhida e só recalcula o total.
      ...(hasExplicit ? { quantity: Math.round(p.totalQty) } : {}),
      totalPrice: p.total,
      totalCost: p.totalCost,
    },
  });
}

// Recalcula os totais a partir das quantidades por slot (dia/refeição). O total
// passa a ser a SOMA dos slots; o desconto por volume segue a soma.
export async function recomputeFromSlots(
  menuId: string,
  slotQuantities: Record<string, number>,
) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const pricing = computeSlotPricing(
    items,
    slotQuantities,
    menu.fixedExpense,
    effectiveFactor(menu.priceFactor, menu.increasePct),
    menu.quantity,
  );
  await prisma.menu.update({
    where: { id: menuId },
    data: {
      slotQuantities: JSON.stringify(slotQuantities),
      quantity: Math.round(pricing.totalQty),
      totalPrice: pricing.total,
      totalCost: pricing.totalCost,
    },
  });
}

// Preenche um dia da semana copiando os pratos (e a quantidade, no modo por slot)
// de um dia de referência — usado ao "voltar/adicionar" um dia ao cardápio.
// Não mexe em dias que já têm pratos naquela refeição.
export async function fillDayFromReference(
  menuId: string,
  day: number,
  onlyMeal?: string, // se informado, preenche só essa refeição (almoço OU jantar)
) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const meals = mealsFor(menu.mealType).filter(
    (m) => !onlyMeal || m === onlyMeal,
  );

  const toCreate: {
    menuId: string;
    preparationId: string;
    dayOfWeek: number;
    mealType: string;
    grams: number;
    costPerMeal: number;
    pricePerMeal: number;
  }[] = [];
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  const slotMode = Object.keys(slotMap).length > 0;

  for (const meal of meals) {
    // Já tem pratos nesse dia/refeição? Então não recria.
    if (items.some((i) => i.dayOfWeek === day && i.mealType === meal)) continue;
    // Dia de referência: menor dia (que não seja o próprio) com pratos nessa refeição.
    const refDays = items
      .filter((i) => i.mealType === meal && i.dayOfWeek !== day)
      .map((i) => i.dayOfWeek);
    if (refDays.length === 0) continue; // sem referência: fica vazio (usa "+ adicionar")
    const refDay = Math.min(...refDays);
    for (const it of items.filter((i) => i.dayOfWeek === refDay && i.mealType === meal)) {
      toCreate.push({
        menuId,
        preparationId: it.preparationId,
        dayOfWeek: day,
        mealType: meal,
        grams: it.grams,
        costPerMeal: it.costPerMeal,
        pricePerMeal: it.pricePerMeal,
      });
    }
    // No modo por slot, copia a quantidade do dia de referência.
    if (slotMode) {
      const refQty = slotMap[slotKey(refDay, meal)] ?? 0;
      if (refQty > 0) slotMap[slotKey(day, meal)] = refQty;
    }
  }

  if (toCreate.length > 0) await prisma.menuItem.createMany({ data: toCreate });
  if (slotMode) {
    await prisma.menu.update({
      where: { id: menuId },
      data: { slotQuantities: JSON.stringify(slotMap) },
    });
  }
}

// Quantidades por slot já efetivas (preenche a distribuição uniforme quando o
// mapa está vazio) — usado para semear a edição por dia/refeição.
export async function currentSlotQuantities(
  menuId: string,
): Promise<Record<string, number>> {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return {};
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const pricing = computeSlotPricing(
    items,
    parseSlotQuantities(menu.slotQuantities),
    menu.fixedExpense,
    menu.priceFactor,
    menu.quantity,
  );
  const out: Record<string, number> = {};
  for (const [k, v] of pricing.perSlot) out[k] = Math.round(v.qty);
  return out;
}
