// Cálculo de custo e preço de venda.
//
// Modelo de custo do ingrediente:
//   - unidade: KG | ML | UN
//   - preço por unidade-base = valor / medida líquida (rendimento)
//     (ex.: paguei R$ 22 por 1,0 kg líquido -> R$ 22/kg)
//   - na receita a quantidade vem em g (p/ KG), ml (p/ ML) ou un (p/ UN)
//   - custo por refeição = quantidade-base * preço por unidade
//     (KG: quantidade em g -> divide por 1000)
//
// A MARGEM de lucro é GLOBAL (sobre o custo total do cardápio), definida pelo
// administrador, e aplicada na geração do cardápio — não por ingrediente.

export interface IngredientCostInput {
  amount: number; // gramatura na receita (g/ml/un)
  price: number; // Valor do kg/L (R$)
  netMeasure: number; // Peso líquido (g/ml)
  unit?: string; // KG | ML | UN (apenas rótulo)
}

// Valor da grama (ou ml/un) = Valor do kg ÷ Peso líquido.
//   Ex.: Valor do kg R$ 34,00 ÷ Peso líquido 800 g = R$ 0,0425 / g
export function pricePerUnit(price: number, netMeasure: number): number {
  return netMeasure > 0 ? price / netMeasure : 0;
}

// Custo de um ingrediente numa preparação (1 refeição):
//   custo = gramatura × valor da grama   (soma de todos os ingredientes depois)
export function ingredientCost(i: IngredientCostInput): number {
  const amount = i.amount > 0 ? i.amount : 0;
  return amount * pricePerUnit(i.price, i.netMeasure);
}

// Custo total de insumos de uma preparação (1 refeição). Sem margem.
export function preparationCost(items: IngredientCostInput[]): number {
  let cost = 0;
  for (const it of items) cost += ingredientCost(it);
  return round2(cost);
}

// Fator efetivo que embute o aumento interno (%). Como preço = custo ÷ fator,
// aumentar o preço em p% equivale a dividir o fator por (1 + p/100). O aumento
// fica embutido no preço e nunca é exibido ao cliente.
//   Ex.: fator 0,40 com aumento de 20% -> fator efetivo 0,40 / 1,20 = 0,3333,
//   e o preço fica 20% maior.
export function effectiveFactor(baseFactor: number, increasePct: number): number {
  const p = increasePct > 0 ? increasePct : 0;
  return baseFactor > 0 ? baseFactor / (1 + p / 100) : baseFactor;
}

// Preço de venda de UMA refeição (marmita):
//   custo total = soma dos insumos da refeição + despesa fixa
//   preço = custo total ÷ fator de precificação
//   Ex.: (4,85 insumos + 7,00 despesa) ÷ 0,40 = R$ 29,62
export function mealPrice(
  ingredientCost: number,
  fixedExpense: number,
  factor: number,
): number {
  const totalCost = ingredientCost + fixedExpense;
  return factor > 0 ? round2(totalCost / factor) : 0;
}

// Escala a gramatura de um ingrediente da preparação para a gramatura-alvo do
// item (proporcional ao total). target=0 mantém a gramatura padrão.
export function scaleGrams(amount: number, prepTotal: number, target: number): number {
  if (target > 0 && prepTotal > 0) return round2((amount * target) / prepTotal);
  return amount;
}

// Custo de um item para uma gramatura-alvo (escala proporcional do custo padrão).
export function costForGrams(
  defaultCost: number,
  prepTotal: number,
  target: number,
): number {
  if (target > 0 && prepTotal > 0) return round2((defaultCost * target) / prepTotal);
  return defaultCost;
}

// Médias por refeição (marmita) a partir dos itens do cardápio: agrupa por slot
// (dia + refeição), soma os insumos, acrescenta a despesa fixa UMA vez e divide
// pelo fator. avgPrice = avgCost / fator (o fator é linear, comuta com a média).
export function refeicaoAverages(
  items: { dayOfWeek: number; mealType: string; cost?: number; costPerMeal?: number }[],
  fixedExpense: number,
  factor: number,
): { avgCost: number; avgPrice: number } {
  const slotCost = new Map<string, number>();
  for (const i of items) {
    const k = `${i.dayOfWeek}-${i.mealType}`;
    const c = i.cost ?? i.costPerMeal ?? 0;
    slotCost.set(k, (slotCost.get(k) ?? 0) + c);
  }
  const costs = [...slotCost.values()].map((c) => c + fixedExpense);
  const n = costs.length || 1;
  const avgCost = costs.reduce((a, b) => a + b, 0) / n;
  const avgPrice = factor > 0 ? avgCost / factor : 0;
  return { avgCost, avgPrice };
}

// Desconto por volume: 14 sem desconto, 28 = 3%, 42 = 5%.
export const QUANTITY_DISCOUNT_PCT: Record<number, number> = { 14: 0, 28: 3, 42: 5 };

// Para quantidades fora das faixas (manual), usa o desconto da faixa de 42
// (sempre considera o valor da de 42 unidades).
export function quantityDiscountPct(quantity: number): number {
  return QUANTITY_DISCOUNT_PCT[quantity] ?? QUANTITY_DISCOUNT_PCT[42];
}

// Total a cobrar de uma quantidade, já com o desconto por volume aplicado.
export function quantityTotal(avgMealPrice: number, quantity: number): number {
  const pct = quantityDiscountPct(quantity);
  return round2(avgMealPrice * quantity * (1 - pct / 100));
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatBRL(n: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(n);
}

// Valores pequenos (ex.: valor da grama) com mais casas decimais.
export function formatBRLFine(n: number): string {
  return (
    "R$ " +
    n.toLocaleString("pt-BR", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    })
  );
}
