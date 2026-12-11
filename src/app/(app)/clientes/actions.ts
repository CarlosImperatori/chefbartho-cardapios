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
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim().toLowerCase() || null,
    document: String(formData.get("document") ?? "").trim(),
    celiac: formData.get("celiac") === "on",
    lactoseFree: formData.get("lactoseFree") === "on",
    restrictions: String(formData.get("restrictions") ?? "").trim(),
    // Flag de primeira compra: marcado = exigir sinal de 20%. Desmarcado = sem sinal
    // (cliente já atendido por fora). Default desmarcado.
    firstPurchase: formData.get("firstPurchase") === "on",
  };
}

export async function createClient(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireArea("clientes");
  const data = readFields(formData);
  if (!data.name) return { error: "Informe o nome do cliente." };
  await prisma.client.create({ data });
  revalidatePath("/clientes");
  return { ok: true };
}

export async function updateClient(formData: FormData) {
  await requireArea("clientes");
  const id = String(formData.get("id"));
  const data = readFields(formData);
  if (!data.name) return;
  await prisma.client.update({ where: { id }, data });
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
}
