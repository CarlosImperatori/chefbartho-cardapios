"use client";

import { useState } from "react";
import {
  PIX_DISCOUNT_PCT,
  COMPANY_PIX_KEY,
  FIRST_PURCHASE_SIGNAL_PCT,
  APPROVAL_TERMS,
  APPROVAL_TERMS_INTRO,
} from "@/lib/constants";
import { formatBRL, round2 } from "@/lib/pricing";
import { clientApproveChef, clientReject, clientRequestChange } from "../actions";

type Method = "PIX" | "CREDITO" | "VR" | "VA";

const PAY_OPTIONS: {
  key: string;
  method: Method;
  option?: "LINK" | "ENTREGA";
  label: string;
  hint: string;
}[] = [
  { key: "PIX", method: "PIX", label: "PIX", hint: `${PIX_DISCOUNT_PCT}% de desconto` },
  { key: "CREDITO_LINK", method: "CREDITO", option: "LINK", label: "Cartão de crédito (link)", hint: "link de pagamento · anexar comprovante" },
  { key: "CREDITO_ENTREGA", method: "CREDITO", option: "ENTREGA", label: "Cartão de crédito (na entrega)", hint: "maquininha na entrega" },
  { key: "VR", method: "VR", label: "Vale-refeição", hint: "na entrega" },
  { key: "VA", method: "VA", label: "Vale-alimentação", hint: "na entrega" },
];

export default function ClientApprovalChef({
  token,
  baseTotal,
  negotiatedPct,
  chargeSignal,
}: {
  token: string;
  baseTotal: number; // total do pedido (já com desconto do plano)
  negotiatedPct: number;
  chargeSignal: boolean;
}) {
  const [method, setMethod] = useState<Method>("PIX");
  const [cardOption, setCardOption] = useState<"ENTREGA" | "LINK">("LINK");
  const [copied, setCopied] = useState(false);
  const [panel, setPanel] = useState<"none" | "reject" | "change">("none");
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);

  const receiptRelevant = method === "PIX" || (method === "CREDITO" && cardOption === "LINK");
  const payDiscountPct = method === "PIX" ? Math.min(100, PIX_DISCOUNT_PCT + negotiatedPct) : negotiatedPct;
  const discountValue = round2((baseTotal * payDiscountPct) / 100);
  const total = round2(baseTotal - discountValue);
  const signal = chargeSignal ? round2((total * FIRST_PURCHASE_SIGNAL_PCT) / 100) : 0;
  const onDelivery = round2(total - signal);
  const paymentOption = method === "CREDITO" ? cardOption : "";

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(COMPANY_PIX_KEY);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
      <div>
        <h2 className="font-semibold mb-1">Forma de pagamento</h2>
        <p className="text-sm text-slate-500 mb-3">Como você prefere pagar?</p>
        <div className="grid grid-cols-2 gap-2">
          {PAY_OPTIONS.map((o) => {
            const selected = o.method === "CREDITO" ? method === "CREDITO" && cardOption === o.option : method === o.method;
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => { setMethod(o.method); if (o.option) setCardOption(o.option); }}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${selected ? "border-emerald-500 bg-emerald-50" : "border-slate-300 hover:bg-slate-50"}`}
              >
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-[11px] text-slate-500">{o.hint}</span>
              </button>
            );
          })}
        </div>

        {method === "PIX" && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm space-y-2">
            <p className="font-medium text-emerald-800">💸 {PIX_DISCOUNT_PCT}% de desconto pagando no PIX</p>
            <div>
              <span className="block text-xs text-slate-500">Chave PIX (CNPJ)</span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded-lg bg-white border border-emerald-200 px-3 py-2 font-mono text-sm">{COMPANY_PIX_KEY}</code>
                <button type="button" onClick={copyKey} className="bg-orange text-white px-3 py-2 text-sm font-medium hover:bg-orange-2">{copied ? "Copiado!" : "Copiar"}</button>
              </div>
            </div>
          </div>
        )}
        {method === "CREDITO" && cardOption === "LINK" && (
          <p className="mt-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">💳 <strong>Cartão via link</strong>: enviaremos o link, você paga e anexa o comprovante abaixo.</p>
        )}
        {method === "CREDITO" && cardOption === "ENTREGA" && (
          <p className="mt-3 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">💳 <strong>Cartão na entrega</strong>: pagamento na maquininha, no ato da entrega.</p>
        )}
        {(method === "VR" || method === "VA") && (
          <p className="mt-3 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">{method === "VR" ? "Vale-refeição" : "Vale-alimentação"}: pagamento somente <strong>na entrega</strong>.</p>
        )}
      </div>

      {/* Resumo */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm space-y-1">
        {discountValue > 0 ? (
          <>
            <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>{formatBRL(baseTotal)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Desconto {method === "PIX" ? (negotiatedPct > 0 ? "PIX + negociado" : "PIX") : "negociado"} ({payDiscountPct}%)</span><span>- {formatBRL(discountValue)}</span></div>
            <div className="flex justify-between font-semibold border-t border-slate-200 pt-1"><span>Total com desconto</span><span>{formatBRL(total)}</span></div>
          </>
        ) : (
          <div className="flex justify-between font-semibold"><span>Total</span><span>{formatBRL(total)}</span></div>
        )}
        {chargeSignal && (
          <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-blue-800 space-y-0.5">
            <div className="flex justify-between font-medium"><span>Sinal ({FIRST_PURCHASE_SIGNAL_PCT}%) — pague agora</span><span>{formatBRL(signal)}</span></div>
            <div className="flex justify-between"><span>Restante na entrega</span><span>{formatBRL(onDelivery)}</span></div>
            <p className="text-[11px] text-blue-600 pt-0.5">Por ser sua primeira compra, pedimos um sinal antecipado, abatido no valor da entrega.</p>
          </div>
        )}
      </div>

      {/* Termo de aceite */}
      <div className={`rounded-xl border p-4 ${termsError ? "border-red-300 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
        <h2 className="font-semibold mb-1">Informações importantes 🐾</h2>
        <p className="text-sm text-slate-500 mb-3">{APPROVAL_TERMS_INTRO}</p>
        <ul className="text-sm text-slate-600 space-y-2 list-disc pl-5">
          {APPROVAL_TERMS.map((t, i) => (<li key={i}>{t}</li>))}
        </ul>
        <label className="flex items-start gap-2 mt-3 cursor-pointer select-none">
          <input type="checkbox" checked={accepted} onChange={(e) => { setAccepted(e.target.checked); if (e.target.checked) setTermsError(false); }} className="mt-0.5 h-4 w-4 accent-emerald-600" />
          <span className="text-sm font-medium">Li e aceito os termos acima.</span>
        </label>
        {termsError && <p className="text-[12px] text-red-600 mt-2">Para aprovar, marque que leu e aceita os termos.</p>}
      </div>

      {/* Aprovar */}
      <form action={clientApproveChef} onSubmit={(e) => { if (!accepted) { e.preventDefault(); setTermsError(true); } }}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="paymentMethod" value={method} />
        <input type="hidden" name="paymentOption" value={paymentOption} />
        <input type="hidden" name="accepted" value={accepted ? "1" : ""} />
        {receiptRelevant && (
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="block text-sm font-medium mb-1">Comprovante do pagamento <span className="font-normal text-slate-400">(opcional)</span></label>
            <input type="file" name="receipt" accept=".pdf,image/png,image/jpeg,image/webp" className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-white file:text-sm" />
          </div>
        )}
        <button type="submit" className="w-full bg-orange text-white py-3 font-display lowercase tracking-tight hover:bg-orange-2 transition-colors">✓ Aprovar cardápio</button>
      </form>

      <div className="flex gap-2">
        <button type="button" onClick={() => setPanel(panel === "change" ? "none" : "change")} className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium hover:bg-slate-50">Solicitar alteração</button>
        <button type="button" onClick={() => setPanel(panel === "reject" ? "none" : "reject")} className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">Reprovar</button>
      </div>

      {panel === "change" && (
        <form action={clientRequestChange} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm font-medium">O que você gostaria de alterar?</label>
          <textarea name="note" required rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm font-medium">Enviar solicitação</button>
        </form>
      )}
      {panel === "reject" && (
        <form action={clientReject} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm font-medium">Qual o motivo da reprovação?</label>
          <textarea name="note" required rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium">Confirmar reprovação</button>
        </form>
      )}
    </div>
  );
}
