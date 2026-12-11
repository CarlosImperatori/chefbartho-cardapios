import "server-only";
import { prisma } from "@/lib/prisma";
import { effectiveSlotQuantities, parseSlotQuantities, slotKey } from "@/lib/slots";
import { parseMealLabels, menuMealTypeLabel } from "@/lib/menu";

export interface Agg {
  name: string; // subproduto (preparação) a produzir
  product: string; // produto base (ex.: Frango)
  group: string;
  portions: number; // total de marmitas que usam este subproduto
  grams: number; // total a produzir (g)
}

// Uma dieta aprovada do período, para a lista de seleção (checkboxes).
export interface MenuOption {
  id: string;
  clientName: string;
  deliveryDate: Date | null;
  mealLabel: string;
  quantity: number;
}

// Total a produzir: gramas; acima de 1 kg mostra em kg.
export function fmtProduce(grams: number): string {
  if (grams >= 1000)
    return (grams / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";
  return Math.round(grams).toLocaleString("pt-BR") + " g";
}

export function fmtPortions(n: number): string {
  return Number.isInteger(n)
    ? String(n)
    : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

// Filtro base: dietas aprovadas com entrega no período. Se `menuIds` vier,
// restringe às dietas selecionadas (array vazio = nenhuma).
function menuWhere(start: Date, end: Date, menuIds?: string[]) {
  return {
    status: "APROVADO",
    deliveryDate: { gte: start, lte: end },
    ...(menuIds ? { id: { in: menuIds } } : {}),
  };
}

async function loadMenus(start: Date, end: Date, menuIds?: string[]) {
  return prisma.menu.findMany({
    where: menuWhere(start, end, menuIds),
    include: {
      items: {
        include: {
          preparation: { include: { ingredients: { include: { ingredient: true } } } },
        },
      },
    },
  });
}

// Lista das dietas aprovadas do período (para o usuário escolher quais entram
// na relação de insumos).
export async function loadMenuOptions(
  start: Date,
  end: Date,
): Promise<MenuOption[]> {
  const menus = await prisma.menu.findMany({
    where: menuWhere(start, end),
    include: { client: { select: { name: true } } },
    orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
  });
  return menus.map((m) => ({
    id: m.id,
    clientName: m.clientNameOverride.trim() || m.client.name,
    deliveryDate: m.deliveryDate,
    mealLabel: menuMealTypeLabel(m.mealType, parseMealLabels(m.mealLabels)),
    quantity: m.quantity,
  }));
}

// Relação de insumos: soma, por subproduto (preparação), quantas marmitas o usam
// e o total a produzir (g), considerando a quantidade por dia/refeição.
// Se `menuIds` vier, considera só as dietas selecionadas.
export async function loadInsumos(
  start: Date,
  end: Date,
  menuIds?: string[],
): Promise<{ aggs: Agg[]; menuCount: number }> {
  const menus = await loadMenus(start, end, menuIds);
  const map = new Map<string, Agg>();
  for (const menu of menus) {
    const qtyBySlot = effectiveSlotQuantities(
      menu.items,
      parseSlotQuantities(menu.slotQuantities),
      menu.quantity,
    );
    for (const item of menu.items) {
      const prep = item.preparation;
      const prepTotal = prep.ingredients.reduce((s, pi) => s + pi.grams, 0);
      const grams = item.grams > 0 ? item.grams : prepTotal;
      const repeats = qtyBySlot.get(slotKey(item.dayOfWeek, item.mealType)) ?? 0;
      if (repeats <= 0) continue;
      const cur = map.get(prep.id) ?? {
        name: prep.name,
        product: prep.product,
        group: prep.group,
        portions: 0,
        grams: 0,
      };
      cur.portions += repeats;
      cur.grams += grams * repeats;
      map.set(prep.id, cur);
    }
  }
  return { aggs: [...map.values()], menuCount: menus.length };
}
