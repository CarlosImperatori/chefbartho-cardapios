"use server";

import { prisma } from "@/lib/prisma";
import { recomputeFromSlots } from "@/app/(app)/cardapios/_engine";
import { recomputeChefMenu } from "@/app/(app)/cardapios/_chef";
import { parseSlotQuantities } from "@/lib/slots";
import { MIN_APPROVAL_MEALS, PLAN_VALUES, planPortions } from "@/lib/constants";
import { saveUpload } from "@/lib/uploads";
import { revalidatePath } from "next/cache";

// Ações públicas do cliente — autenticadas apenas pelo token do link.
// Não exigem login. A data de entrega NUNCA é alterada por estas ações.

async function menuByToken(token: string) {
  if (!token) return null;
  return prisma.menu.findUnique({ where: { publicToken: token } });
}

// Aprovação do cliente (Chef Barthô): a quantidade de porções é definida pelo
// atendente (não muda no link). O cliente só escolhe a forma de pagamento e
// aceita os termos.
export async function clientApproveChef(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "");
  const paymentOption = String(formData.get("paymentOption") ?? "");
  const accepted = String(formData.get("accepted") ?? "") !== "";
  if (!accepted) return;
  const menu = await menuByToken(token);
  if (!menu) return;

  // Plano e quantidades por receita escolhidos pelo cliente no link.
  const rawPlan = String(formData.get("planType") ?? "");
  const planType = PLAN_VALUES.includes(rawPlan as never) ? rawPlan : menu.planType;
  const slotQuantities = parseSlotQuantities(String(formData.get("slotQuantities") ?? "{}"));
  // Pedido mínimo do plano (pela soma das receitas): Quinzenal 15 · Mensal 30 · Trimestral 90.
  const totalPortions = Object.values(slotQuantities).reduce((s, n) => s + n, 0);
  if (totalPortions < planPortions(planType)) return;

  let receiptKey = menu.paymentReceipt;
  const receipt = formData.get("receipt");
  if (receipt instanceof File && receipt.size > 0) {
    const saved = await saveUpload("receipts", menu.id, receipt);
    if ("key" in saved) receiptKey = saved.key;
  }

  await prisma.menu.update({
    where: { id: menu.id },
    data: {
      planType,
      slotQuantities: JSON.stringify(slotQuantities),
      status: "APROVADO",
      clientNote: "",
      clientAction: "APROVOU",
      clientActionAt: new Date(),
      clientActionSeen: false,
      clientPaymentMethod: paymentMethod,
      clientPaymentOption: paymentOption,
      paymentReceipt: receiptKey,
      editUnlocked: false,
    },
  });
  // Recalcula o total com o plano/quantidade escolhidos.
  await recomputeChefMenu(menu.id);
  await prisma.client.update({
    where: { id: menu.clientId },
    data: { firstPurchase: false },
  });
  revalidatePath(`/aprovar/${token}`);
  revalidatePath(`/cardapios/${menu.id}`);
  revalidatePath("/cardapios");
  revalidatePath("/", "layout");
}

export async function clientApprove(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "");
  const paymentOption = String(formData.get("paymentOption") ?? "");
  // Termo de aceite obrigatório — sem o aceite não aprova (trava servidor).
  const accepted = String(formData.get("accepted") ?? "") !== "";
  if (!accepted) return;
  const menu = await menuByToken(token);
  if (!menu) return;

  // Quantidades por dia/refeição escolhidas pelo cliente (soma = total).
  const slotQuantities = parseSlotQuantities(String(formData.get("slotQuantities") ?? "{}"));
  const total = Object.values(slotQuantities).reduce((s, n) => s + n, 0);
  // Pedido mínimo: o cliente não pode aprovar menos que o mínimo (redistribui em outro dia).
  if (total < MIN_APPROVAL_MEALS) return;

  // Comprovante é OPCIONAL: se o cliente anexar um arquivo válido, guarda; senão,
  // aprova normalmente sem comprovante.
  let receiptKey = menu.paymentReceipt;
  const receipt = formData.get("receipt");
  if (receipt instanceof File && receipt.size > 0) {
    const saved = await saveUpload("receipts", menu.id, receipt);
    if ("key" in saved) receiptKey = saved.key;
  }

  await recomputeFromSlots(menu.id, slotQuantities);
  await prisma.menu.update({
    where: { id: menu.id },
    data: {
      status: "APROVADO",
      clientNote: "",
      clientAction: "APROVOU",
      clientActionAt: new Date(),
      clientActionSeen: false,
      clientPaymentMethod: paymentMethod,
      clientPaymentOption: paymentOption,
      paymentReceipt: receiptKey,
      editUnlocked: false, // aprovado = bloqueado para edição
    },
  });
  // Depois da 1ª compra aprovada, o cliente deixa de exigir o sinal de 20% nas
  // próximas compras (o sinal vale só na primeira compra).
  await prisma.client.update({
    where: { id: menu.clientId },
    data: { firstPurchase: false },
  });
  revalidatePath(`/aprovar/${token}`);
  revalidatePath(`/cardapios/${menu.id}`);
  revalidatePath("/cardapios");
  revalidatePath("/", "layout");
}

export async function clientReject(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const menu = await menuByToken(token);
  if (!menu || !note) return;
  await prisma.menu.update({
    where: { id: menu.id },
    data: {
      status: "REPROVADO",
      clientNote: note,
      clientAction: "REPROVOU",
      clientActionAt: new Date(),
      clientActionSeen: false,
    },
  });
  revalidatePath(`/aprovar/${token}`);
  revalidatePath(`/cardapios/${menu.id}`);
  revalidatePath("/cardapios");
  revalidatePath("/", "layout");
}

export async function clientRequestChange(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const menu = await menuByToken(token);
  if (!menu || !note) return;
  await prisma.menu.update({
    where: { id: menu.id },
    data: {
      status: "ENVIADO",
      clientNote: note,
      clientAction: "ALTERACAO",
      clientActionAt: new Date(),
      clientActionSeen: false,
      // Conta as alterações pedidas pelo cliente antes de aprovar.
      changeRequests: { increment: 1 },
    },
  });
  revalidatePath(`/aprovar/${token}`);
  revalidatePath(`/cardapios/${menu.id}`);
  revalidatePath("/cardapios");
  revalidatePath("/", "layout");
}
