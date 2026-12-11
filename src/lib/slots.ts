// Quantidade de marmitas por dia/refeição (slot). Um slot é a marmita de um dia
// e refeição: chave `${dayOfWeek}-${mealType}` (ex.: "1-ALMOCO").
//
// O cliente pode pedir quantidades diferentes por dia (mais num dia, menos noutro,
// zero para excluir). O total é a SOMA dos slots. Quando o mapa está vazio, o
// sistema distribui a quantidade total igualmente entre os slots (retrocompatível).

import { mealPrice, round2, QUANTITY_DISCOUNT_PCT } from "./pricing";

export function slotKey(day: number, meal: string): string {
  return `${day}-${meal}`;
}

// Lê o mapa de quantidades por slot (JSON). Ignora valores inválidos/negativos.
export function parseSlotQuantities(json: string): Record<string, number> {
  try {
    const obj = JSON.parse(json || "{}");
    const out: Record<string, number> = {};
    for (const k of Object.keys(obj)) {
      const n = Math.floor(Number(obj[k]));
      if (Number.isFinite(n) && n >= 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

// Desconto por volume conforme a SOMA total de marmitas (faixas como limiares):
//   >= 42 -> 5% · >= 28 -> 3% · abaixo -> 0%.
export function volumeDiscountForTotal(total: number): number {
  const tiers = Object.entries(QUANTITY_DISCOUNT_PCT)
    .map(([q, p]) => [Number(q), p] as [number, number])
    .sort((a, b) => b[0] - a[0]);
  for (const [q, p] of tiers) if (total >= q) return p;
  return 0;
}

// Total de um plano com quantidade uniforme: distribui `quantity` igualmente
// entre os dias (inteiros, a sobra vai para os primeiros) e soma o valor de cada
// marmita do dia, aplicando o desconto por volume no total. Espelha exatamente o
// computeSlotPricing no modo sem quantidades por dia — usado para o preview dos
// botões 14/28/42, para o preço do botão bater com o total ao selecioná-lo.
// `unitsSortedByDayMeal` são os preços por marmita de cada dia/refeição, na
// ordem (dia, refeição).
export function uniformPlanTotal(
  unitsSortedByDayMeal: number[],
  quantity: number,
): { subtotal: number; total: number; volumePct: number } {
  const n = unitsSortedByDayMeal.length;
  if (n === 0) return { subtotal: 0, total: 0, volumePct: 0 };
  const q = Math.max(0, Math.round(quantity));
  const base = Math.floor(q / n);
  let rem = q - base * n;
  let subtotal = 0;
  for (const u of unitsSortedByDayMeal) {
    const qd = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
    subtotal += qd * u;
  }
  const volumePct = volumeDiscountForTotal(q);
  return {
    subtotal: round2(subtotal),
    total: round2(subtotal * (1 - volumePct / 100)),
    volumePct,
  };
}

export interface SlotItem {
  dayOfWeek: number;
  mealType: string;
  costPerMeal: number;
}

// Custo (insumos) de cada slot = soma do custo dos pratos daquele dia/refeição.
export function slotCosts(items: SlotItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = slotKey(it.dayOfWeek, it.mealType);
    m.set(k, (m.get(k) ?? 0) + it.costPerMeal);
  }
  return m;
}

// Quantidade efetiva de cada slot existente: usa o mapa salvo; se vazio, distribui
// a quantidade total entre os slots.
//
// Importante: a distribuição é feita em NÚMEROS INTEIROS que somam EXATAMENTE o
// total (método do maior resto). Antes era `total ÷ nº de slots` em float e cada
// dia era arredondado só na exibição — então um total não divisível (ex.: 24 em
// 10 slots = 2,4 → exibia 2 por dia, somando 20) não batia com o total mostrado.
export function effectiveSlotQuantities(
  items: SlotItem[],
  slotQuantities: Record<string, number>,
  fallbackTotal: number,
): Map<string, number> {
  const costs = slotCosts(items);
  const keys = [...costs.keys()];
  const out = new Map<string, number>();
  const hasExplicit = Object.keys(slotQuantities).length > 0;
  if (hasExplicit) {
    for (const k of keys) out.set(k, Math.max(0, Math.floor(slotQuantities[k] ?? 0)));
    return out;
  }
  const n = keys.length;
  if (n === 0) return out;
  const total = Math.max(0, Math.round(fallbackTotal));
  const base = Math.floor(total / n);
  let rem = total - base * n; // sobra a distribuir (+1 por slot)
  // Ordena por dia e refeição para que os primeiros dias recebam a sobra de
  // forma estável (independe da ordem em que os itens vieram do banco).
  const ordered = [...keys].sort((a, b) => {
    const [da, ma] = a.split("-");
    const [dbb, mb] = b.split("-");
    return Number(da) - Number(dbb) || ma.localeCompare(mb);
  });
  for (const k of ordered) {
    out.set(k, base + (rem > 0 ? 1 : 0));
    if (rem > 0) rem--;
  }
  return out;
}

export interface SlotPricing {
  perSlot: Map<string, { qty: number; unit: number; cost: number }>;
  totalQty: number;
  subtotal: number; // valor sem desconto de volume
  volumePct: number;
  volumeValue: number;
  total: number; // com desconto de volume
  totalCost: number; // custo (insumos + despesa) × quantidade
}

// Preço a partir das quantidades por slot: valor de cada marmita do slot ×
// quantidade, somando tudo, e aplicando o desconto por volume conforme o total.
// applyVolume=false devolve o valor cheio (usado no editor do cliente).
export function computeSlotPricing(
  items: SlotItem[],
  slotQuantities: Record<string, number>,
  fixedExpense: number,
  factor: number,
  fallbackTotal: number,
  applyVolume = true,
): SlotPricing {
  const costs = slotCosts(items);
  const qtys = effectiveSlotQuantities(items, slotQuantities, fallbackTotal);
  const perSlot = new Map<string, { qty: number; unit: number; cost: number }>();
  let totalQty = 0;
  let subtotal = 0;
  let totalCost = 0;
  for (const [k, cost] of costs) {
    const qty = qtys.get(k) ?? 0;
    const unit = mealPrice(cost, fixedExpense, factor);
    perSlot.set(k, { qty, unit, cost });
    totalQty += qty;
    subtotal += qty * unit;
    totalCost += qty * (cost + fixedExpense);
  }
  const volumePct = applyVolume ? volumeDiscountForTotal(Math.round(totalQty)) : 0;
  const total = round2(subtotal * (1 - volumePct / 100));
  return {
    perSlot,
    totalQty,
    subtotal: round2(subtotal),
    volumePct,
    volumeValue: round2(subtotal - total),
    total,
    totalCost: round2(totalCost),
  };
}
