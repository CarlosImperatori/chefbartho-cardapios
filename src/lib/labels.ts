import "server-only";
import { prisma } from "@/lib/prisma";
import { labelsToZpl, type LabelInput, type CompEntry } from "@/lib/zpl";
import { labelsToEpl } from "@/lib/epl";
import { MACRO_GROUP_VALUES } from "@/lib/constants";
import { effectiveSlotQuantities, parseSlotQuantities, slotKey } from "@/lib/slots";
import { parseMealLabels, mealLabel as resolveMealLabel } from "@/lib/menu";

export type LabelKind = "menu" | "order";

const mealOrder = (m: string) => (m === "ALMOCO" ? 0 : 1);
const groupOrder = (g: string) =>
  (MACRO_GROUP_VALUES as readonly string[]).indexOf(g);

// Agrupa entradas por dia + refeição (uma etiqueta = a marmita do dia).
function groupByDayMeal<T extends { dayOfWeek: number; mealType: string }>(
  rows: T[],
): { dayOfWeek: number; mealType: string; rows: T[] }[] {
  const slots = new Map<string, { dayOfWeek: number; mealType: string; rows: T[] }>();
  for (const r of rows) {
    const key = `${r.dayOfWeek}-${r.mealType}`;
    let slot = slots.get(key);
    if (!slot) {
      slot = { dayOfWeek: r.dayOfWeek, mealType: r.mealType, rows: [] };
      slots.set(key, slot);
    }
    slot.rows.push(r);
  }
  return [...slots.values()].sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek || mealOrder(a.mealType) - mealOrder(b.mealType),
  );
}

function pack(clientName: string, labels: LabelInput[]) {
  return {
    clientName,
    labels,
    zpl: labelsToZpl(labels),
    epl: labelsToEpl(labels),
  };
}

// Cardápio elaborado (Menu): a gramatura do prato = soma das gramas dos
// ingredientes da preparação.
async function buildFromMenu(id: string) {
  const menu = await prisma.menu.findUnique({
    where: { id },
    include: {
      client: true,
      items: {
        include: {
          preparation: {
            include: { ingredients: { include: { ingredient: true } } },
          },
        },
      },
    },
  });
  if (!menu) return null;

  // Marmitas por dia/refeição (slot). Uma etiqueta por marmita; slot com 0 não gera.
  const qtyBySlot = effectiveSlotQuantities(
    menu.items,
    parseSlotQuantities(menu.slotQuantities),
    menu.quantity,
  );

  const menuMealLabels = parseMealLabels(menu.mealLabels);
  // Nome exibido nesta dieta (override do cardápio ou o do cadastro).
  const clientName = menu.clientNameOverride.trim() || menu.client.name;
  const labels: LabelInput[] = [];
  for (const slot of groupByDayMeal(menu.items)) {
    const qty = Math.round(qtyBySlot.get(slotKey(slot.dayOfWeek, slot.mealType)) ?? 0);
    if (qty <= 0) continue; // quantidade zero: não produz etiqueta
    const label: LabelInput = {
      client: clientName,
      dayOfWeek: slot.dayOfWeek,
      mealType: slot.mealType,
      mealLabel: resolveMealLabel(slot.mealType, menuMealLabels),
      producedAt: menu.producedAt,
      composition: [...slot.rows]
        .sort(
          (a, b) =>
            groupOrder(a.preparation.group) - groupOrder(b.preparation.group),
        )
        .map<CompEntry>((it) => {
          const prepTotal = it.preparation.ingredients.reduce(
            (s, pi) => s + pi.grams,
            0,
          );
          return {
            recipe: it.preparation.name,
            grams: it.grams > 0 ? it.grams : prepTotal, // gramatura da dieta
          };
        }),
    };
    for (let i = 0; i < qty; i++) labels.push(label);
  }

  return pack(clientName, labels);
}

// Dieta manual (ProductionOrder): a gramatura vem direto do prato.
async function buildFromOrder(id: string) {
  const order = await prisma.productionOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order) return null;

  const labels: LabelInput[] = groupByDayMeal(order.items).map((slot) => ({
    client: order.clientName,
    dayOfWeek: slot.dayOfWeek,
    mealType: slot.mealType,
    producedAt: order.producedAt,
    composition: [...slot.rows]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map<CompEntry>((it) => ({ recipe: it.dish, grams: it.grams })),
  }));

  return pack(order.clientName, labels);
}

export async function buildLabels(kind: LabelKind, id: string) {
  return kind === "order" ? buildFromOrder(id) : buildFromMenu(id);
}
