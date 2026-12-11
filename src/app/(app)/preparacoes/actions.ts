"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { MACRO_GROUP_VALUES } from "@/lib/constants";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

interface Line {
  ingredientId: string;
  grams: number;
}

function parseLines(raw: string): Line[] {
  try {
    const arr = JSON.parse(raw) as Line[];
    return arr
      .filter((l) => l.ingredientId && Number(l.grams) > 0)
      .map((l) => ({ ingredientId: l.ingredientId, grams: Number(l.grams) }));
  } catch {
    return [];
  }
}

export interface SaveResult {
  error?: string;
}

async function deriveAllergens(lines: Line[]) {
  const ids = lines.map((l) => l.ingredientId);
  const ings = await prisma.ingredient.findMany({
    where: { id: { in: ids } },
    select: { id: true, containsGluten: true, containsLactose: true },
  });
  return {
    gluten: ings.some((i) => i.containsGluten),
    lactose: ings.some((i) => i.containsLactose),
  };
}

export async function savePreparation(formData: FormData): Promise<void> {
  await requireArea("preparacoes");
  const id = String(formData.get("id") ?? "");
  const product = String(formData.get("product") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const group = String(formData.get("group") ?? "");
  const manualGluten = formData.get("manualGluten") === "on";
  const manualLactose = formData.get("manualLactose") === "on";
  const lines = parseLines(String(formData.get("lines") ?? "[]"));

  if (!product || !name || !MACRO_GROUP_VALUES.includes(group as never)) {
    redirect("/preparacoes?erro=campos");
  }

  const derived = await deriveAllergens(lines);
  const containsGluten = derived.gluten || manualGluten;
  const containsLactose = derived.lactose || manualLactose;

  if (id) {
    await prisma.preparation.update({
      where: { id },
      data: {
        product,
        name,
        group,
        containsGluten,
        containsLactose,
        ingredients: {
          deleteMany: {},
          create: lines.map((l) => ({
            ingredientId: l.ingredientId,
            grams: l.grams,
          })),
        },
      },
    });
  } else {
    await prisma.preparation.create({
      data: {
        product,
        name,
        group,
        containsGluten,
        containsLactose,
        ingredients: {
          create: lines.map((l) => ({
            ingredientId: l.ingredientId,
            grams: l.grams,
          })),
        },
      },
    });
  }
  revalidatePath("/preparacoes");
  redirect("/preparacoes");
}

export async function togglePreparation(formData: FormData) {
  await requireArea("preparacoes");
  const id = String(formData.get("id"));
  const p = await prisma.preparation.findUnique({ where: { id } });
  if (p) {
    await prisma.preparation.update({
      where: { id },
      data: { active: !p.active },
    });
    revalidatePath("/preparacoes");
  }
}
