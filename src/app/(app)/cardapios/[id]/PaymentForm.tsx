"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import {
  PAYMENT_METHODS,
  ADVANCE_METHODS,
  FIRST_PURCHASE_SIGNAL_PCT,
  MAX_INSTALLMENTS,
} from "@/lib/constants";
import { computePayment } from "@/lib/payment";
import { formatBRL } from "@/lib/pricing";
import { savePayment } from "../actions";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}>
      <dt className="text-slate-500">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export interface PaymentInitial {
  mainMethod: string;
  advanceMethod: string;
  fullPrepaid: boolean;
  installments: number;
  status: string;
}

export default function PaymentForm({
  menuId,
  subtotal,
  isFirstPurchase,
  negotiatedPct,
  initial,
}: {
  menuId: string;
  subtotal: number;
  isFirstPurchase: boolean;
  negotiatedPct: number; // desconto negociado autorizado no cardápio
  initial?: PaymentInitial;
}) {
  const [mainMethod, setMainMethod] = useState(initial?.mainMethod ?? "PIX");
  const [advanceMethod, setAdvanceMethod] = useState(initial?.advanceMethod ?? "PIX");
  const [fullPrepaid, setFullPrepaid] = useState(initial?.fullPrepaid ?? false);
  const [installments, setInstallments] = useState(initial?.installments ?? 1);
  const [firstPurchase, setFirstPurchase] = useState(isFirstPurchase);

  const b = computePayment({
    subtotal,
    isFirstPurchase: firstPurchase,
    fullPrepaid,
    mainMethod,
    advanceMethod,
    installments,
    negotiatedPct,
  });

  return (
    <form action={savePayment} className="space-y-4">
      <input type="hidden" name="menuId" value={menuId} />

      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          name="firstPurchase"
          checked={firstPurchase}
          onChange={(e) => setFirstPurchase(e.target.checked)}
        />
        Primeira compra — cobrar sinal de {FIRST_PURCHASE_SIGNAL_PCT}%
      </label>

      {firstPurchase && (
        <div className="text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
          🔵 Primeira compra: sinal de {FIRST_PURCHASE_SIGNAL_PCT}% (PIX ou cartão),
          abatido na entrega. Desmarque se o cliente já é atendido.
        </div>
      )}

      <div>
        <label className="block text-sm font-medium mb-1">Forma de pagamento</label>
        <select
          name="mainMethod"
          value={mainMethod}
          onChange={(e) => setMainMethod(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
              {m.discount ? ` (${m.discount}% desconto)` : ""}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="fullPrepaid"
          checked={fullPrepaid}
          onChange={(e) => setFullPrepaid(e.target.checked)}
        />
        Pagar 100% antecipado (sem cobrança na entrega)
      </label>

      {b.paysAdvance && (
        <div>
          <label className="block text-sm font-medium mb-1">
            {fullPrepaid ? "Pagamento antecipado via" : "Sinal via"}
          </label>
          <div className="flex gap-2">
            {ADVANCE_METHODS.map((am) => (
              <label key={am} className="flex items-center gap-2 text-sm border border-slate-300 rounded-lg px-3 py-2 cursor-pointer">
                <input
                  type="radio"
                  name="advanceMethod"
                  value={am}
                  checked={advanceMethod === am}
                  onChange={(e) => setAdvanceMethod(e.target.value)}
                />
                {am === "PIX" ? "PIX" : "Cartão de crédito"}
              </label>
            ))}
          </div>
        </div>
      )}

      {b.onlineByCard && (
        <div>
          <label className="block text-sm font-medium mb-1">Parcelas (sem juros)</label>
          <select
            name="installments"
            value={installments}
            onChange={(e) => setInstallments(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}x</option>
            ))}
          </select>
        </div>
      )}

      {/* Breakdown ao vivo */}
      <dl className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
        <Row label="Subtotal" value={formatBRL(subtotal)} />
        {b.discountValue - b.negotiatedValue > 0 && (
          <Row
            label={`Desconto PIX (${b.discountPct}%)`}
            value={`- ${formatBRL(b.discountValue - b.negotiatedValue)}`}
          />
        )}
        {b.negotiatedValue > 0 && (
          <Row
            label={`Desconto negociado (${b.negotiatedPct}%)`}
            value={`- ${formatBRL(b.negotiatedValue)}`}
          />
        )}
        <Row label="Total" value={formatBRL(b.total)} strong />
        <div className="border-t border-slate-200 my-1" />
        <Row
          label={b.signalPct === 100 ? "Pagar agora (100%)" : b.signalPct === 20 ? "Sinal agora (20%)" : "Pagar agora"}
          value={formatBRL(b.payNow)}
          strong
        />
        {b.onlineByCard && b.payNow > 0 && (
          <Row label="No cartão" value={`${b.installments}x de ${formatBRL(b.installmentValue)}`} />
        )}
        <Row label="Cobrar na entrega" value={formatBRL(b.payOnDelivery)} strong />
      </dl>

      {b.warnings.map((w, i) => (
        <p key={i} className="text-xs text-amber-700">⚠️ {w}</p>
      ))}

      <div className="flex items-center gap-3">
        <Button type="submit">Salvar pagamento</Button>
        {initial && <span className="text-xs text-emerald-600">Plano de pagamento salvo.</span>}
      </div>
      <p className="text-xs text-slate-400">
        Este plano calcula o desconto do PIX, o desconto negociado, o sinal da 1ª
        compra e o valor a pagar na entrega. A cobrança é feita pela maquininha/PIX
        da loja.
      </p>
    </form>
  );
}
