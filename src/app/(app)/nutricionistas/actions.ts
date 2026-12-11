"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { revalidatePath } from "next/cache";

export interface FormState {
  error?: string;
  ok?: boolean;
}

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    crn: String(formData.get("crn") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim().toLowerCase() || null,
  };
}

export async function createNutritionist(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireArea("nutricionistas");
  const data = readFields(formData);
  if (!data.name) return { error: "Informe o nome do nutricionista." };
  await prisma.nutritionist.create({ data });
  revalidatePath("/nutricionistas");
  return { ok: true };
}

export async function updateNutritionist(formData: FormData) {
  await requireArea("nutricionistas");
  const id = String(formData.get("id"));
  const data = readFields(formData);
  if (!data.name) return;
  await prisma.nutritionist.update({ where: { id }, data });
  revalidatePath("/nutricionistas");
}

// Ativa/desativa (não exclui — preserva o vínculo histórico com cardápios).
export async function toggleNutritionist(formData: FormData) {
  await requireArea("nutricionistas");
  const id = String(formData.get("id"));
  const n = await prisma.nutritionist.findUnique({ where: { id } });
  if (!n) return;
  await prisma.nutritionist.update({
    where: { id },
    data: { active: !n.active },
  });
  revalidatePath("/nutricionistas");
}
