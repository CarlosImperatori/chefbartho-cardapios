// Regras de pagamento da Chef Barthô.
//
//  - PIX: 5% de desconto. VA, VR, débito e crédito: sem desconto.
//  - 1ª compra: sinal obrigatório de 20% antecipado, SOMENTE via PIX ou cartão de
//    crédito (link). O sinal é abatido do total a pagar na entrega.
//  - Pagar 100% antecipado: sem cobrança na entrega.
//  - VA/VR: não gera link online; o restante é pago na entrega. (O sinal da 1ª
//    compra, quando houver, ainda é via PIX ou cartão.)
//  - Crédito: até 3x sem juros (parcelamento da parte paga online).

import {
  paymentMethod,
  FIRST_PURCHASE_SIGNAL_PCT,
  ADVANCE_METHODS,
  MAX_INSTALLMENTS,
} from "@/lib/constants";
import { round2 } from "@/lib/pricing";

export interface PaymentInput {
  subtotal: number; // total do cardápio (menu.totalPrice)
  isFirstPurchase: boolean;
  fullPrepaid: boolean; // pagar 100% antecipado
  mainMethod: string; // forma de pagamento principal (restante/entrega)
  advanceMethod: string; // PIX | CREDITO — usado para sinal ou 100% antecipado
  installments: number; // parcelas (apenas crédito)
  negotiatedPct?: number; // desconto negociado (manual) já autorizado
}

export interface PaymentBreakdown {
  discountPct: number; // desconto automático do PIX
  discountValue: number; // desconto total (PIX + negociado)
  negotiatedPct: number; // desconto negociado aplicado
  negotiatedValue: number; // valor do desconto negociado
  total: number; // subtotal após desconto
  signalPct: number; // 0, 20 ou 100
  payNow: number; // valor a pagar antecipado (sinal ou total)
  payOnDelivery: number; // valor a cobrar na entrega
  paysAdvance: boolean; // se há pagamento antecipado
  onlineByCard: boolean; // pagamento antecipado via cartão
  installments: number;
  installmentValue: number;
  warnings: string[];
}

function clampInstallments(n: number): number {
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.floor(n), MAX_INSTALLMENTS);
}

export function computePayment(input: PaymentInput): PaymentBreakdown {
  const warnings: string[] = [];
  const fullPrepaid = input.fullPrepaid;
  const paysAdvance = fullPrepaid || input.isFirstPurchase;

  // Desconto PIX: aplica conforme o método que efetivamente paga o pedido.
  const pixForDiscount = fullPrepaid
    ? input.advanceMethod === "PIX"
    : input.mainMethod === "PIX";
  const discountPct = pixForDiscount ? (paymentMethod("PIX")?.discount ?? 0) : 0;

  // Desconto negociado (manual): SOMA com o desconto do PIX quando o pagamento
  // é via PIX (acumulam); nos demais, vale sozinho.
  const negotiatedPct = Math.max(0, Math.min(input.negotiatedPct ?? 0, 100));
  const negotiatedValue = round2((input.subtotal * negotiatedPct) / 100);

  const totalDiscountPct = Math.min(discountPct + negotiatedPct, 100);
  const total = round2(input.subtotal * (1 - totalDiscountPct / 100));
  const discountValue = round2(input.subtotal - total);

  const signalPct = fullPrepaid
    ? 100
    : input.isFirstPurchase
      ? FIRST_PURCHASE_SIGNAL_PCT
      : 0;

  const payNow = round2((total * signalPct) / 100);
  const payOnDelivery = round2(total - payNow);

  // Validação do método antecipado
  if (paysAdvance && !ADVANCE_METHODS.includes(input.advanceMethod as never)) {
    warnings.push("O pagamento antecipado (sinal ou 100%) deve ser via PIX ou cartão de crédito.");
  }
  if (input.isFirstPurchase && !fullPrepaid) {
    warnings.push(
      `Primeira compra: sinal de ${FIRST_PURCHASE_SIGNAL_PCT}% obrigatório, abatido na entrega.`,
    );
  }

  const onlineByCard = paysAdvance && input.advanceMethod === "CREDITO";
  const installments = onlineByCard ? clampInstallments(input.installments) : 1;
  const installmentValue = round2(payNow / installments);

  return {
    discountPct,
    discountValue,
    negotiatedPct,
    negotiatedValue,
    total,
    signalPct,
    payNow,
    payOnDelivery,
    paysAdvance,
    onlineByCard,
    installments,
    installmentValue,
    warnings,
  };
}
