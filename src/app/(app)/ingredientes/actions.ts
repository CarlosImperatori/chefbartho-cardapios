"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { MACRO_GROUP_VALUES, INGREDIENT_UNIT_VALUES } from "@/lib/constants";
import { setPriceFactor, setFixedExpense, setDefaultGramsByGroup } from "@/lib/settings";
import { revalidatePath } from "next/cache";

export interface FormState {
  error?: string;
  ok?: boolean;
}

function parseNum(v: FormDataEntryValue | null): number {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function readFields(formData: FormData) {
  const unit = String(formData.get("unit") ?? "KG");
  let netMeasure = parseNum(formData.get("netMeasure"));
  if (netMeasure <= 0) netMeasure = 1; // evita divisão por zero
  return {
    name: String(formData.get("name") ?? "").trim(),
    group: String(formData.get("group") ?? ""),
    unit: INGREDIENT_UNIT_VALUES.includes(unit as never) ? unit : "KG",
    grossMeasure: parseNum(formData.get("grossMeasure")),
    netMeasure,
    price: parseNum(formData.get("price")),
    containsGluten: formData.get("containsGluten") === "on",
    containsLactose: formData.get("containsLactose") === "on",
  };
}

export async function createIngredient(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireArea("ingredientes");
  const data = readFields(formData);
  if (!data.name) return { error: "Informe o nome do ingrediente." };
  if (!MACRO_GROUP_VALUES.includes(data.group as never)) {
    return { error: "Selecione um grupo válido." };
  }

  const exists = await prisma.ingredient.findUnique({
    where: { name_group: { name: data.name, group: data.group } },
  });
  if (exists) return { error: "Já existe este ingrediente neste grupo." };

  await prisma.ingredient.create({ data });
  revalidatePath("/ingredientes");
  return { ok: true };
}

export async function updateIngredient(formData: FormData) {
  await requireArea("ingredientes");
  const id = String(formData.get("id"));
  const data = readFields(formData);
  if (!data.name || !MACRO_GROUP_VALUES.includes(data.group as never)) return;
  await prisma.ingredient.update({ where: { id }, data });
  revalidatePath("/ingredientes");
}

export async function toggleIngredient(formData: FormData) {
  await requireArea("ingredientes");
  const id = String(formData.get("id"));
  const ing = await prisma.ingredient.findUnique({ where: { id } });
  if (ing) {
    await prisma.ingredient.update({
      where: { id },
      data: { active: !ing.active },
    });
    revalidatePath("/ingredientes");
  }
}

// Precificação global do cardápio: despesa fixa por refeição + fator.
// Preço da refeição = (insumos + despesa fixa) ÷ fator.
export async function savePricing(formData: FormData) {
  await requireArea("ingredientes");
  await setFixedExpense(parseNum(formData.get("fixedExpense")));
  await setPriceFactor(parseNum(formData.get("priceFactor")));

  // Gramatura padrão por grupo (vazio = sem padrão para o grupo).
  const grams: Record<string, number> = {};
  for (const g of MACRO_GROUP_VALUES) {
    const n = parseNum(formData.get(`grams_${g}`));
    if (n > 0) grams[g] = n;
  }
  await setDefaultGramsByGroup(grams);

  revalidatePath("/ingredientes");
  revalidatePath("/cardapios");
}
