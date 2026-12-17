"use client";

import { useState } from "react";
import {
  PIX_DISCOUNT_PCT,
  COMPANY_PIX_KEY,
  FIRST_PURCHASE_SIGNAL_PCT,
  APPROVAL_TERMS,
  APPROVAL_TERMS_INTRO,
  planLabel,
  planPortions,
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

export interface RecipeOption {
  index: number;
  label: string;
  perPortion: number;
  defaultQty: number;
  groups: { label: string; items: { name: string; amount: string }[] }[];
}

export default function ClientApprovalChef({
  token,
  recipes,
  plans,
  initialPlan,
  negotiatedPct,
  chargeSignal,
}: {
  token: string;
  recipes: RecipeOption[];
  plans: { value: string; label: string; pct: number }[];
  initialPlan: string;
  negotiatedPct: number;
  chargeSignal: boolean;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [qty, setQty] = useState<Record<number, number>>(
    Object.fromEntries(recipes.map((r) => [r.index, r.defaultQty])),
  );
  const [method, setMethod] = useState<Method>("PIX");
  const [cardOption, setCardOption] = useState<"ENTREGA" | "LINK">("LINK");
  const [copied, setCopied] = useState(false);
  const [panel, setPanel] = useState<"none" | "reject" | "change">("none");
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);

  const setRecipeQty = (index: number, v: string) => {
    const n = Math.max(0, Math.min(99999, Math.floor(Number(v) || 0)));
    setQty((prev) => ({ ...prev, [index]: n }));
  };

  // Distribui uma quantidade total igualmente entre as receitas.
  const distribute = (totalQ: number) => {
    const next: Record<number, number> = {};
    const n = recipes.length || 1;
    const base = Math.floor(totalQ / n);
    let rem = totalQ - base * n;
    for (const r of recipes) {
      next[r.index] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
    return next;
  };
  // Ao escolher o plano, as porções do plano (15/30/90) são distribuídas entre as
  // receitas (a soma passa a ser o padrão do plano).
  const choosePlan = (planValue: string) => {
    setPlan(planValue);
    setQty(distribute(planPortions(planValue)));
  };

  const planPct = plans.find((p) => p.value === plan)?.pct ?? 0;
  const subtotal = round2(recipes.reduce((s, r) => s + r.perPortion * (qty[r.index] ?? 0), 0));
  const totalPortions = recipes.reduce((s, r) => s + (qty[r.index] ?? 0), 0);
  const afterPlan = round2(subtotal * (1 - planPct / 100));

  // Pedido mínimo do plano (pela SOMA das receitas): Quinzenal 15 · Mensal 30 · Trimestral 90.
  const minPortions = planPortions(plan);
  const belowMin = totalPortions < minPortions;
  const missing = Math.max(0, minPortions - totalPortions);

  const receiptRelevant = method === "PIX" || (method === "CREDITO" && cardOption === "LINK");
  const payDiscountPct = method === "PIX" ? Math.min(100, PIX_DISCOUNT_PCT + negotiatedPct) : negotiatedPct;
  const discountValue = round2((afterPlan * payDiscountPct) / 100);
  const total = round2(afterPlan - discountValue);
  const signal = chargeSignal ? round2((total * FIRST_PURCHASE_SIGNAL_PCT) / 100) : 0;
  const onDelivery = round2(total - signal);
  const paymentOption = method === "CREDITO" ? cardOption : "";
  const slotQuantitiesJSON = JSON.stringify(
    Object.fromEntries(recipes.map((r) => [`${r.index}-ALMOCO`, qty[r.index] ?? 0])),
  );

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
      {/* Plano */}
      <div>
        <h2 className="font-semibold mb-1">Escolha o plano</h2>
        <div className="flex flex-wrap gap-2">
          {plans.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => choosePlan(p.value)}
              className={`flex-1 min-w-[100px] rounded-xl border px-3 py-3 text-center text-sm font-semibold transition ${plan === p.value ? "border-emerald-500 bg-emerald-50" : "border-slate-300 hover:bg-slate-50"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Receitas com quantidade */}
      <div>
        <h2 className="font-semibold mb-1">Quantas porções de cada receita?</h2>
        <p className="text-sm text-slate-500 mb-3">Ajuste a quantidade de cada receita — o valor total soma todas.</p>
        <div className="space-y-3">
          {recipes.map((r) => (
            <div key={r.index} className="rounded-xl border border-slate-200 p-3">
              <p className="font-semibold text-sm mb-2">{r.label}</p>
              <div className="space-y-2">
                {r.groups.map((g, gi) => (
                  <div key={gi}>
                    <p className="text-[11px] uppercase tracking-wide text-slate-400">{g.label}</p>
                    <ul>
                      {g.items.map((it, i) => (
                        <li key={i} className="flex justify-between text-sm">
                          <span className="font-medium">{it.name}</span>
                          <span className="text-slate-500">{it.amount}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setRecipeQty(r.index, String((qty[r.index] ?? 0) - 1))} className="w-8 h-8 rounded-lg border border-slate-300 text-lg leading-none hover:bg-slate-50">−</button>
                  <input type="number" min={0} inputMode="numeric" value={qty[r.index] ?? 0} onChange={(e) => setRecipeQty(r.index, e.target.value)} className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-sm" />
                  <button type="button" onClick={() => setRecipeQty(r.index, String((qty[r.index] ?? 0) + 1))} className="w-8 h-8 rounded-lg border border-slate-300 text-lg leading-none hover:bg-slate-50">+</button>
                  <span className="text-sm text-slate-500">porções</span>
                </div>
                <span className="text-sm font-medium">{formatBRL(round2(r.perPortion * (qty[r.index] ?? 0)))}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Total: <strong className={belowMin ? "text-red-600" : undefined}>{totalPortions} porções</strong>
          {belowMin && <span className="text-red-600"> · mínimo do plano {planLabel(plan)}: {minPortions} (faltam {missing})</span>}
        </p>
      </div>

      {/* Forma de pagamento */}
      <div>
        <h2 className="font-semibold mb-1">Forma de pagamento</h2>
        <div className="grid grid-cols-2 gap-2">
          {PAY_OPTIONS.map((o) => {
            const selected = o.method === "CREDITO" ? method === "CREDITO" && cardOption === o.option : method === o.method;
            return (
              <button key={o.key} type="button" onClick={() => { setMethod(o.method); if (o.option) setCardOption(o.option); }} className={`rounded-xl border px-3 py-2.5 text-left transition ${selected ? "border-emerald-500 bg-emerald-50" : "border-slate-300 hover:bg-slate-50"}`}>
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
      </div>

      {/* Resumo */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm space-y-1">
        {planPct > 0 && (
          <>
            <div className="flex justify-between text-slate-500"><span>Subtotal ({totalPortions} porções)</span><span>{formatBRL(subtotal)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Desconto do plano ({planPct}%)</span><span>- {formatBRL(round2(subtotal - afterPlan))}</span></div>
          </>
        )}
        {discountValue > 0 ? (
          <>
            {planPct === 0 && <div className="flex justify-between text-slate-500"><span>Subtotal ({totalPortions} porções)</span><span>{formatBRL(afterPlan)}</span></div>}
            <div className="flex justify-between text-emerald-700"><span>Desconto {method === "PIX" ? (negotiatedPct > 0 ? "PIX + negociado" : "PIX") : "negociado"} ({payDiscountPct}%)</span><span>- {formatBRL(discountValue)}</span></div>
            <div className="flex justify-between font-semibold border-t border-slate-200 pt-1"><span>Total</span><span>{formatBRL(total)}</span></div>
          </>
        ) : (
          <div className="flex justify-between font-semibold border-t border-slate-200 pt-1"><span>Total</span><span>{formatBRL(total)}</span></div>
        )}
        {chargeSignal && (
          <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-blue-800 space-y-0.5">
            <div className="flex justify-between font-medium"><span>Sinal ({FIRST_PURCHASE_SIGNAL_PCT}%) — pague agora</span><span>{formatBRL(signal)}</span></div>
            <div className="flex justify-between"><span>Restante na entrega</span><span>{formatBRL(onDelivery)}</span></div>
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
      <form action={clientApproveChef} onSubmit={(e) => { if (!accepted || belowMin) { e.preventDefault(); if (!accepted) setTermsError(true); } }}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="planType" value={plan} />
        <input type="hidden" name="slotQuantities" value={slotQuantitiesJSON} />
        <input type="hidden" name="paymentMethod" value={method} />
        <input type="hidden" name="paymentOption" value={paymentOption} />
        <input type="hidden" name="accepted" value={accepted ? "1" : ""} />
        {receiptRelevant && (
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="block text-sm font-medium mb-1">Comprovante do pagamento <span className="font-normal text-slate-400">(opcional)</span></label>
            <input type="file" name="receipt" accept=".pdf,image/png,image/jpeg,image/webp" className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-white file:text-sm" />
          </div>
        )}
        <button type="submit" disabled={belowMin} className="w-full bg-orange text-white py-3 font-display lowercase tracking-tight hover:bg-orange-2 transition-colors disabled:opacity-50">✓ Aprovar cardápio</button>
        {belowMin && <p className="text-[11px] text-red-500 mt-1 text-center">O mínimo do plano {planLabel(plan)} é {minPortions} porções (faltam {missing}). Aumente a quantidade para aprovar.</p>}
      </form>

      <div className="flex gap-2">
        <button type="button" onClick={() => setPanel(panel === "change" ? "none" : "change")} className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium hover:bg-slate-50">Solicitar alteração</button>
        <button type="button" onClick={() => setPanel(panel === "reject" ? "none" : "reject")} className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">Reprovar</button>
      </div>
      {panel === "change" && (
        <form action={clientRequestChange} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <textarea name="note" required rows={3} placeholder="O que você gostaria de alterar?" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm font-medium">Enviar solicitação</button>
        </form>
      )}
      {panel === "reject" && (
        <form action={clientReject} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <textarea name="note" required rows={3} placeholder="Qual o motivo da reprovação?" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium">Confirmar reprovação</button>
        </form>
      )}
    </div>
  );
}
