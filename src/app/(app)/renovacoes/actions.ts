"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { revalidatePath } from "next/cache";

// Registra (ou remove) a data do contato de renovação feito com o cliente.
// dateStr: "yyyy-mm-dd" para marcar; null para desmarcar.
export async function setRenewalContact(clientId: string, dateStr: string | null) {
  await requireArea("renovacoes");
  const renewalContactAt = dateStr ? new Date(dateStr + "T12:00:00") : null;
  await prisma.client.update({
    where: { id: clientId },
    data: { renewalContactAt },
  });
  revalidatePath("/renovacoes");
  return { ok: true };
}
