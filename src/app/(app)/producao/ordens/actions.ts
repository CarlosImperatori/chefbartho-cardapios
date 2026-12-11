"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { PRODUCTION_STATUS_VALUES } from "@/lib/constants";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

type Kind = "menu" | "order";

// Atualiza o status de produção (cardápio elaborado OU dieta manual).
// awaitingNote é obrigatório quando o status é AGUARDANDO_PRODUTO (o que está
// aguardando). Nos demais status a nota é limpa.
export async function setProductionStatus(
  kind: Kind,
  id: string,
  status: string,
  awaitingNote = "",
) {
  await requireArea("producao_ordens");
  if (!PRODUCTION_STATUS_VALUES.includes(status as never)) {
    return { error: "Status inválido." };
  }
  const note = String(awaitingNote ?? "").trim();
  if (status === "AGUARDANDO_PRODUTO" && !note) {
    return { error: "Informe o que está aguardando." };
  }
  // Ao finalizar, registra a data de fabricação (usada na etiqueta: validade +90d e lote).
  // Só AGUARDANDO_PRODUTO guarda a nota; os outros status a limpam.
  const data =
    status === "FINALIZADO"
      ? { productionStatus: status, producedAt: new Date(), awaitingNote: "" }
      : status === "AGUARDANDO_PRODUTO"
        ? { productionStatus: status, awaitingNote: note }
        : { productionStatus: status, awaitingNote: "" };

  if (kind === "order") {
    await prisma.productionOrder.update({ where: { id }, data });
  } else {
    await prisma.menu.update({ where: { id }, data });
  }
  revalidatePath("/producao/ordens");
  return { ok: true };
}

interface ManualItemInput {
  dayOfWeek: number;
  mealType: string;
  dish: string;
  grams: number;
}

// Cria uma dieta manual (somente produção). Os PRATOS são opcionais: sem eles a
// ordem entra no kanban apenas para acompanhar a produção (sem etiquetas).
// Refeição e quantidade são opcionais e servem só para os selos do card.
export async function createManualOrder(formData: FormData) {
  const user = await requireArea("producao_ordens");

  const clientName = String(formData.get("clientName") ?? "").trim();
  const source = String(formData.get("source") ?? "Manual").trim() || "Manual";
  const note = String(formData.get("note") ?? "").trim();
  const deliveryRaw = String(formData.get("deliveryDate") ?? "").trim();
  const mealRaw = String(formData.get("mealType") ?? "").trim();
  const qtyRaw = String(formData.get("quantity") ?? "").trim();

  const mealType = ["ALMOCO", "JANTAR", "AMBOS"].includes(mealRaw)
    ? mealRaw
    : null;
  const qtyNum = Number(qtyRaw);
  const quantity =
    Number.isFinite(qtyNum) && qtyNum > 0 ? Math.floor(qtyNum) : null;

  let items: ManualItemInput[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }
  // Sanitiza e descarta linhas sem prato.
  const clean = items
    .filter((i) => i && String(i.dish ?? "").trim() !== "")
    .map((i, idx) => ({
      dayOfWeek: Number(i.dayOfWeek) || 0,
      mealType: i.mealType === "JANTAR" ? "JANTAR" : "ALMOCO",
      dish: String(i.dish).trim(),
      grams: Math.max(0, Number(i.grams) || 0),
      sortOrder: idx,
    }));

  if (!clientName) {
    redirect("/producao/ordens/nova?erro=nome");
  }
  if (!deliveryRaw) {
    redirect("/producao/ordens/nova?erro=data");
  }

  await prisma.productionOrder.create({
    data: {
      clientName,
      source,
      note,
      mealType,
      quantity,
      deliveryDate: new Date(deliveryRaw + "T12:00:00"),
      createdById: user.id,
      items: clean.length > 0 ? { create: clean } : undefined,
    },
  });

  revalidatePath("/producao/ordens");
  redirect("/producao/ordens");
}

// Exclui uma dieta manual.
export async function deleteManualOrder(id: string) {
  await requireArea("producao_ordens");
  await prisma.productionOrder.delete({ where: { id } });
  revalidatePath("/producao/ordens");
}
