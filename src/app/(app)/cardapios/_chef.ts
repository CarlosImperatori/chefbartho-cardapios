import "server-only";
import { prisma } from "@/lib/prisma";
import { mealPrice, ingredientCost, effectiveFactor, round2 } from "@/lib/pricing";
import { getPlanDiscounts } from "@/lib/settings";
import { planPortions } from "@/lib/constants";
import { parseSlotQuantities, slotKey } from "@/lib/slots";

// Chef Barthô: o cardápio é montado por INGREDIENTES (uma ou mais receitas, sem
// dias da semana, sem almoço/jantar). Cada ingrediente usa a PREPARAÇÃO
// correspondente (Produto base = Subproduto = nome do ingrediente, grupo do
// ingrediente, 1 ingrediente = o próprio, 100 por porção). O item do cardápio
// aponta para essa preparação; a gramatura real da receita fica em MenuItem.grams.

// Garante a preparação do ingrediente (mesma que o botão "Replicar ingredientes
// em preparações" cria). Cria se não existir; reaproveitada entre cardápios.
export async function ensureIngredientPrep(ingredientId: string): Promise<string | null> {
  const ing = await prisma.ingredient.findUnique({ where: { id: ingredientId } });
  if (!ing) return null;
  const existing = await prisma.preparation.findUnique({
    where: { product_name: { product: ing.name, name: ing.name } },
  });
  if (existing) return existing.id;
  const prep = await prisma.preparation.create({
    data: {
      product: ing.name,
      name: ing.name,
      group: ing.group,
      containsGluten: ing.containsGluten,
      containsLactose: ing.containsLactose,
      ingredients: { create: [{ ingredientId: ing.id, grams: 100 }] },
    },
  });
  return prep.id;
}

// Quantidade (porções) de cada receita. Se já houver quantidades definidas
// (slotQuantities), usa-as; senão, DISTRIBUI as porções do plano (15/30/90)
// igualmente entre as receitas — assim a SOMA começa no padrão do plano.
export function effectiveRecipeQtys(
  slotMap: Record<string, number>,
  recipeIndices: number[],
  planType: string,
): Map<number, number> {
  const out = new Map<number, number>();
  const hasExplicit = recipeIndices.some((i) => slotMap[slotKey(i, "ALMOCO")] != null);
  if (hasExplicit) {
    for (const i of recipeIndices) {
      const v = slotMap[slotKey(i, "ALMOCO")];
      out.set(i, v != null && v >= 0 ? Math.floor(v) : 0);
    }
    return out;
  }
  const total = planPortions(planType);
  const n = recipeIndices.length || 1;
  const base = Math.floor(total / n);
  let rem = total - base * n;
  for (const i of recipeIndices) {
    out.set(i, base + (rem > 0 ? 1 : 0));
    if (rem > 0) rem--;
  }
  return out;
}

// Recalcula os totais do cardápio Chef. Pode haver VÁRIAS receitas (opções), cada
// uma com SUA quantidade de porções. Total = Σ (preço da receita × qtd da receita)
// × (1 − desconto do plano). quantity do menu = Σ das quantidades das receitas.
export async function recomputeChefMenu(menuId: string) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  // custo (ingredientes) por receita
  const byRecipe = new Map<number, number>();
  for (const it of items) byRecipe.set(it.dayOfWeek, (byRecipe.get(it.dayOfWeek) ?? 0) + it.costPerMeal);
  const discounts = await getPlanDiscounts();
  const pct = discounts[menu.planType] ?? 0;
  const qtys = effectiveRecipeQtys(slotMap, [...byRecipe.keys()], menu.planType);
  let subtotal = 0;
  let costFull = 0;
  let totalPortions = 0;
  for (const [idx, cost] of byRecipe) {
    const qty = qtys.get(idx) ?? 0;
    subtotal += mealPrice(cost, menu.fixedExpense, effFator) * qty;
    costFull += (cost + menu.fixedExpense) * qty;
    totalPortions += qty;
  }
  const total = round2(subtotal * (1 - pct / 100));
  await prisma.menu.update({
    where: { id: menuId },
    data: { quantity: totalPortions, totalPrice: total, totalCost: round2(costFull) },
  });
}

// Define a quantidade de porções de UMA receita (grava em slotQuantities) e
// recalcula o total.
export async function setRecipeQtyChef(menuId: string, recipeIndex: number, qty: number) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  slotMap[slotKey(recipeIndex, "ALMOCO")] = Math.max(0, Math.floor(qty));
  await prisma.menu.update({
    where: { id: menuId },
    data: { slotQuantities: JSON.stringify(slotMap) },
  });
  await recomputeChefMenu(menuId);
}

// Adiciona um ingrediente a uma receita (recipeIndex = dayOfWeek).
export async function addIngredientItem(
  menuId: string,
  ingredientId: string,
  grams: number,
  recipeIndex = 0,
) {
  const [menu, ing] = await Promise.all([
    prisma.menu.findUnique({ where: { id: menuId } }),
    prisma.ingredient.findUnique({ where: { id: ingredientId } }),
  ]);
  if (!menu || !ing) return;
  const prepId = await ensureIngredientPrep(ingredientId);
  if (!prepId) return;
  const g = grams > 0 ? grams : 100;
  const idx = Number.isInteger(recipeIndex) && recipeIndex >= 0 ? recipeIndex : 0;
  const cost = ingredientCost({ amount: g, price: ing.price, netMeasure: ing.netMeasure });
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  await prisma.menuItem.create({
    data: {
      menuId,
      preparationId: prepId,
      dayOfWeek: idx,
      mealType: "ALMOCO",
      grams: g,
      costPerMeal: cost,
      pricePerMeal: mealPrice(cost, 0, effFator),
    },
  });
  await recomputeChefMenu(menuId);
}

// Remove uma receita inteira (todos os itens daquele dayOfWeek).
export async function removeRecipe(menuId: string, recipeIndex: number) {
  await prisma.menuItem.deleteMany({ where: { menuId, dayOfWeek: recipeIndex } });
  await recomputeChefMenu(menuId);
}

// Altera a gramatura de um item (recalcula o custo a partir do ingrediente).
export async function setItemGramsChef(menuId: string, itemId: string, grams: number) {
  const item = await prisma.menuItem.findUnique({
    where: { id: itemId },
    include: { preparation: { include: { ingredients: { include: { ingredient: true } } } } },
  });
  if (!item || item.menuId !== menuId) return;
  const ing = item.preparation.ingredients[0]?.ingredient;
  if (!ing) return;
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const g = grams > 0 ? grams : 0;
  const cost = ingredientCost({ amount: g, price: ing.price, netMeasure: ing.netMeasure });
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  await prisma.menuItem.update({
    where: { id: itemId },
    data: { grams: g, costPerMeal: cost, pricePerMeal: mealPrice(cost, 0, effFator) },
  });
  await recomputeChefMenu(menuId);
}

// Receita do cardápio: itens (ingredientes) agrupados por grupo macro.
export async function loadChefRecipe(menuId: string) {
  const items = await prisma.menuItem.findMany({
    where: { menuId },
    include: { preparation: { include: { ingredients: { include: { ingredient: true } } } } },
  });
  return items.map((it) => {
    const ing = it.preparation.ingredients[0]?.ingredient;
    return {
      itemId: it.id,
      group: ing?.group ?? it.preparation.group,
      ingredientId: ing?.id ?? "",
      name: ing?.name ?? it.preparation.name,
      unit: ing?.unit ?? "KG",
      grams: it.grams,
      cost: it.costPerMeal,
    };
  });
}
