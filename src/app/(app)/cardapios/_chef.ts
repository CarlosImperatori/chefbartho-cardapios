import "server-only";
import { prisma } from "@/lib/prisma";
import { mealPrice, ingredientCost, effectiveFactor, round2 } from "@/lib/pricing";
import { getPlanDiscounts } from "@/lib/settings";
import { WRAP_PRODUCT } from "@/lib/constants";

// Chef Barthô: o cardápio é uma RECEITA ÚNICA montada por INGREDIENTES (sem
// preparações, sem dias da semana, sem almoço/jantar). Para reaproveitar todo o
// motor/telas existentes, cada ingrediente escolhido vira uma "preparação"
// interna de 1 ingrediente (base 100 g), marcada com este product e invisível
// ao usuário. O item do cardápio fica num único slot (dia 0 / ALMOCO).

// Preparação-embrulho de um ingrediente (cria se não existir). Reaproveitada
// entre cardápios; a gramatura real fica em MenuItem.grams.
export async function ensureIngredientPrep(ingredientId: string): Promise<string | null> {
  const ing = await prisma.ingredient.findUnique({ where: { id: ingredientId } });
  if (!ing) return null;
  const existing = await prisma.preparation.findUnique({
    where: { product_name: { product: WRAP_PRODUCT, name: ing.name } },
  });
  if (existing) return existing.id;
  const prep = await prisma.preparation.create({
    data: {
      product: WRAP_PRODUCT,
      name: ing.name,
      group: ing.group,
      containsGluten: ing.containsGluten,
      containsLactose: ing.containsLactose,
      ingredients: { create: [{ ingredientId: ing.id, grams: 100 }] },
    },
  });
  return prep.id;
}

// Recalcula os totais do cardápio Chef. Pode haver VÁRIAS receitas (opções que o
// pet reveza) — cada receita é identificada por dayOfWeek (0,1,2…). O preço por
// porção é a MÉDIA das receitas: (soma dos ingredientes da receita + despesa) ÷
// fator. Total = média × porções × (1 − desconto do plano).
export async function recomputeChefMenu(menuId: string) {
  const menu = await prisma.menu.findUnique({ where: { id: menuId } });
  if (!menu) return;
  const items = await prisma.menuItem.findMany({ where: { menuId } });
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  // Agrupa os itens por receita (dayOfWeek).
  const byRecipe = new Map<number, number>(); // recipe -> soma de custos
  for (const it of items) byRecipe.set(it.dayOfWeek, (byRecipe.get(it.dayOfWeek) ?? 0) + it.costPerMeal);
  const recipeCount = byRecipe.size || 1;
  let sumPrice = 0;
  let sumCostFull = 0;
  for (const cost of byRecipe.values()) {
    sumPrice += mealPrice(cost, menu.fixedExpense, effFator);
    sumCostFull += cost + menu.fixedExpense;
  }
  const pricePerPortion = sumPrice / recipeCount;
  const costPerPortion = sumCostFull / recipeCount;
  const discounts = await getPlanDiscounts();
  const pct = discounts[menu.planType] ?? 0;
  const total = round2(pricePerPortion * menu.quantity * (1 - pct / 100));
  const totalCost = round2(costPerPortion * menu.quantity);
  await prisma.menu.update({
    where: { id: menuId },
    data: { totalPrice: total, totalCost },
  });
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
