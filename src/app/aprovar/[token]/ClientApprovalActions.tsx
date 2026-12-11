"use client";

import { useState } from "react";
import {
  PIX_DISCOUNT_PCT,
  COMPANY_PIX_KEY,
  MIN_APPROVAL_MEALS,
  MEAL_QUANTITIES,
  FIRST_PURCHASE_SIGNAL_PCT,
  APPROVAL_TERMS,
  APPROVAL_TERMS_INTRO,
} from "@/lib/constants";
import { formatBRL, round2, QUANTITY_DISCOUNT_PCT } from "@/lib/pricing";
import { clientApprove, clientReject, clientRequestChange } from "../actions";

type Method = "PIX" | "CREDITO" | "VR" | "VA";

// Opções de pagamento exibidas ao cliente. O cartão de crédito vira DUAS opções:
// via link (exige comprovante) e na entrega (não exige). No back-end continuam
// como method=CREDITO + option=LINK/ENTREGA.
type PayOption = {
  key: string;
  method: Method;
  option?: "LINK" | "ENTREGA";
  label: string;
  hint: string;
};

const PAY_OPTIONS: PayOption[] = [
  { key: "PIX", method: "PIX", label: "PIX", hint: `${PIX_DISCOUNT_PCT}% de desconto` },
  {
    key: "CREDITO_LINK",
    method: "CREDITO",
    option: "LINK",
    label: "Cartão de crédito (link)",
    hint: "link de pagamento · anexar comprovante",
  },
  {
    key: "CREDITO_ENTREGA",
    method: "CREDITO",
    option: "ENTREGA",
    label: "Cartão de crédito (na entrega)",
    hint: "maquininha na entrega",
  },
  { key: "VR", method: "VR", label: "Vale-refeição", hint: "na entrega" },
  { key: "VA", method: "VA", label: "Vale-alimentação", hint: "na entrega" },
];

export interface ClientSlot {
  key: string;
  dayLabel: string;
  mealLabel: string;
  unit: number; // valor de 1 marmita deste dia/refeição (sem desconto)
  qty: number;
  dishes: string[]; // sabores (pratos) do dia/refeição
}

export default function ClientApprovalActions({
  token,
  slots,
  negotiatedPct,
  chargeSignal,
}: {
  token: string;
  slots: ClientSlot[];
  isFirstPurchase: boolean;
  negotiatedPct: number;
  chargeSignal: boolean;
}) {
  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>(
    Object.fromEntries(slots.map((s) => [s.key, s.qty])),
  );
  const [method, setMethod] = useState<Method>("PIX");
  const [cardOption, setCardOption] = useState<"ENTREGA" | "LINK">("LINK");
  const [copied, setCopied] = useState(false);
  const [panel, setPanel] = useState<"none" | "reject" | "change">("none");
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);

  // Comprovante é OPCIONAL. O campo aparece nos pagamentos antecipados (PIX ou
  // link de cartão) só como conveniência — não bloqueia a aprovação.
  const receiptRelevant =
    method === "PIX" || (method === "CREDITO" && cardOption === "LINK");

  const setQty = (key: string, v: string) => {
    const n = Math.max(0, Math.min(999, Math.floor(Number(v) || 0)));
    setQtyByKey((prev) => ({ ...prev, [key]: n }));
  };

  // Distribui uma quantidade total igualmente entre os dias (faixa 14/28/42).
  const distribute = (q: number) => {
    const keys = slots.map((s) => s.key);
    if (!keys.length) return;
    const per = Math.floor(q / keys.length);
    let rem = q - per * keys.length;
    const next: Record<string, number> = {};
    for (const k of keys) {
      next[k] = per + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
    setQtyByKey(next);
  };

  // Desconto por volume conforme o total: >= 42 → 5% · >= 28 → 3% · abaixo → 0%.
  const volumeDiscountForTotal = (t: number) =>
    t >= 42 ? QUANTITY_DISCOUNT_PCT[42] : t >= 28 ? QUANTITY_DISCOUNT_PCT[28] : 0;

  // Preço de um plano (14/28/42): distribui a quantidade igualmente entre os dias
  // e soma o valor de cada marmita do dia (com o desconto por volume). Usa o mesmo
  // cálculo do resumo, então o preço do botão bate com o total ao selecioná-lo.
  const planTotal = (q: number) => {
    const n = slots.length || 1;
    const base = Math.floor(q / n);
    let rem = q - base * n;
    const vol = volumeDiscountForTotal(q);
    let sub = 0;
    for (const s of slots) {
      const qd = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      sub += round2(qd * round2(s.unit * (1 - vol / 100)));
    }
    return round2(sub);
  };

  const totalQty = slots.reduce((s, sl) => s + (qtyByKey[sl.key] ?? 0), 0);
  const belowMin = totalQty < MIN_APPROVAL_MEALS;
  const missing = Math.max(0, MIN_APPROVAL_MEALS - totalQty);
  // Desconto por volume conforme a quantidade total. O desconto é aplicado no
  // VALOR DE CADA MARMITA do dia, então cada receita já mostra o preço com desconto.
  const volumePct = volumeDiscountForTotal(totalQty);
  const unitWithVolume = (unit: number) => round2(unit * (1 - volumePct / 100));
  // Subtotal (após volume) = soma das linhas por dia, já com o desconto embutido.
  const afterVolume = round2(
    slots.reduce(
      (s, sl) => s + round2((qtyByKey[sl.key] ?? 0) * unitWithVolume(sl.unit)),
      0,
    ),
  );
  // Desconto conforme a forma escolhida: PIX = desconto do PIX; Crédito/VA/VR = negociado.
  // No PIX, o desconto do PIX SOMA com o desconto negociado (acumulam).
  const payDiscountPct =
    method === "PIX"
      ? Math.min(100, PIX_DISCOUNT_PCT + negotiatedPct)
      : negotiatedPct;
  const discountValue = round2((afterVolume * payDiscountPct) / 100);
  const total = round2(afterVolume - discountValue);
  // Sinal antecipado da 1ª compra (só quando o servidor autoriza), sobre o total.
  const signal = chargeSignal
    ? round2((total * FIRST_PURCHASE_SIGNAL_PCT) / 100)
    : 0;
  const onDelivery = round2(total - signal);
  const slotQuantitiesJSON = JSON.stringify(qtyByKey);

  // Forma de pagamento gravada na aprovação.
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
      {/* Quantidade por dia/refeição */}
      <div>
        <h2 className="font-semibold mb-1">Quantas marmitas?</h2>
        <p className="text-sm text-slate-500 mb-3">
          Escolha um plano abaixo e, se quiser, ajuste a quantidade de cada dia — o
          valor soma ou diminui conforme sua escolha. O pedido mínimo é de{" "}
          <strong>{MIN_APPROVAL_MEALS} refeições</strong>.
        </p>

        {/* Planos 14 / 28 / 42 */}
        <div className="flex gap-2 mb-3">
          {MEAL_QUANTITIES.map((q) => {
            const selected = totalQty === q;
            const planPrice = planTotal(q);
            return (
              <button
                key={q}
                type="button"
                onClick={() => distribute(q)}
                className={`flex-1 rounded-xl border px-2 py-2 text-center transition ${
                  selected
                    ? "border-emerald-500 bg-emerald-50"
                    : "border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="text-sm font-semibold">{q} refeições</div>
                <div className="text-[11px] text-slate-500">
                  {formatBRL(planPrice)}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 mb-2">
          Ajuste por dia (coloque <strong>0</strong> para não querer aquele dia):
        </p>
        <div className="space-y-2">
          {slots.map((s) => {
            const q = qtyByKey[s.key] ?? 0;
            return (
              <div
                key={s.key}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${
                  q > 0 ? "border-slate-300" : "border-slate-200 bg-slate-50 opacity-70"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    {s.dayLabel} <span className="text-slate-400">· {s.mealLabel}</span>
                  </div>
                  {s.dishes.length > 0 && (
                    <div className="text-[11px] text-slate-600 leading-snug">
                      {s.dishes.join(" · ")}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    {formatBRL(unitWithVolume(s.unit))} / marmita
                    {q > 0 && <> · {formatBRL(round2(q * unitWithVolume(s.unit)))}</>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQty(s.key, String(q - 1))}
                    className="w-8 h-8 rounded-lg border border-slate-300 text-lg leading-none hover:bg-slate-50"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={q}
                    onChange={(e) => setQty(s.key, e.target.value)}
                    className="w-14 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setQty(s.key, String(q + 1))}
                    className="w-8 h-8 rounded-lg border border-slate-300 text-lg leading-none hover:bg-slate-50"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 text-sm text-slate-600">
          Total:{" "}
          <strong className={belowMin ? "text-red-600" : undefined}>
            {totalQty} marmita(s)
          </strong>
          {belowMin && (
            <span className="text-red-600">
              {" "}· mínimo {MIN_APPROVAL_MEALS} (faltam {missing})
            </span>
          )}
        </div>
      </div>

      {/* Forma de pagamento */}
      <div>
        <h2 className="font-semibold mb-1">Forma de pagamento</h2>
        <p className="text-sm text-slate-500 mb-3">Como você prefere pagar?</p>
        <div className="grid grid-cols-2 gap-2">
          {PAY_OPTIONS.map((o) => {
            const selected =
              o.method === "CREDITO"
                ? method === "CREDITO" && cardOption === o.option
                : method === o.method;
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => {
                  setMethod(o.method);
                  if (o.option) setCardOption(o.option);
                }}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  selected
                    ? "border-emerald-500 bg-emerald-50"
                    : "border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-[11px] text-slate-500">{o.hint}</span>
              </button>
            );
          })}
        </div>

        {/* Detalhe por forma de pagamento */}
        {method === "PIX" && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm space-y-2">
            <p className="font-medium text-emerald-800">
              💸 {PIX_DISCOUNT_PCT}% de desconto pagando no PIX
            </p>
            {!chargeSignal && (
              <p className="rounded-lg bg-white border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                ⏱️ No PIX o pagamento é <strong>antecipado de 100% do valor</strong>,
                feito <strong>no ato</strong> em que você aprova o cardápio (dá o de
                acordo). Não há sinal parcial no PIX.
              </p>
            )}
            {chargeSignal && (
              <p className="rounded-lg bg-white border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                Na sua <strong>primeira compra</strong> pedimos um{" "}
                <strong>sinal de {FIRST_PURCHASE_SIGNAL_PCT}%</strong> antecipado via
                PIX (o restante fica para a entrega).
              </p>
            )}
            <div>
              <span className="block text-xs text-slate-500">Chave PIX (CNPJ)</span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded-lg bg-white border border-emerald-200 px-3 py-2 font-mono text-sm">
                  {COMPANY_PIX_KEY}
                </code>
                <button
                  type="button"
                  onClick={copyKey}
                  className="bg-orange text-white px-3 py-2 text-sm font-medium hover:bg-orange-2"
                >
                  {copied ? "Copiado!" : "Copiar"}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Depois de pagar, anexe o comprovante no campo abaixo para conseguir
              aprovar o cardápio.
            </p>
          </div>
        )}

        {method === "CREDITO" && cardOption === "LINK" && (
          <p className="mt-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
            💳 <strong>Cartão via link de pagamento</strong>: enviaremos o link,
            você paga e <strong>anexa o comprovante</strong> no campo abaixo para
            aprovar.
          </p>
        )}

        {method === "CREDITO" && cardOption === "ENTREGA" && (
          <p className="mt-3 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
            💳 <strong>Cartão na entrega</strong>: pagamento na maquininha, no ato
            da entrega. Não precisa anexar comprovante.
          </p>
        )}

        {(method === "VR" || method === "VA") && (
          <p className="mt-3 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
            {method === "VR" ? "Vale-refeição (VR)" : "Vale-alimentação (VA)"}: pagamento
            somente <strong>na entrega</strong>, na maquininha.
          </p>
        )}
      </div>

      {/* Resumo */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm space-y-1">
        {discountValue > 0 ? (
          <>
            <div className="flex justify-between text-slate-500">
              <span>Subtotal ({totalQty} refeições)</span>
              <span>{formatBRL(afterVolume)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>
                Desconto{" "}
                {method === "PIX"
                  ? negotiatedPct > 0
                    ? "PIX + negociado"
                    : "PIX"
                  : "negociado"}{" "}
                ({payDiscountPct}%)
              </span>
              <span>- {formatBRL(discountValue)}</span>
            </div>
            <div className="flex justify-between font-semibold border-t border-slate-200 pt-1">
              <span>Total com desconto</span>
              <span>{formatBRL(total)}</span>
            </div>
          </>
        ) : (
          <div className="flex justify-between font-semibold">
            <span>Total ({totalQty} refeições)</span>
            <span>{formatBRL(total)}</span>
          </div>
        )}

        {chargeSignal && (
          <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-blue-800 space-y-0.5">
            <div className="flex justify-between font-medium">
              <span>Sinal ({FIRST_PURCHASE_SIGNAL_PCT}%) antecipado — pague agora</span>
              <span>{formatBRL(signal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Restante na entrega</span>
              <span>{formatBRL(onDelivery)}</span>
            </div>
            <p className="text-[11px] text-blue-600 pt-0.5">
              Por ser sua primeira compra, pedimos um sinal antecipado (via PIX ou
              link de cartão), abatido no valor da entrega.
            </p>
          </div>
        )}
      </div>

      {/* Termo de aceite */}
      <div
        className={`rounded-xl border p-4 ${
          termsError ? "border-red-300 bg-red-50" : "border-slate-200 bg-slate-50"
        }`}
      >
        <h2 className="font-semibold mb-1">Informações importantes 💚</h2>
        <p className="text-sm text-slate-500 mb-3">{APPROVAL_TERMS_INTRO}</p>
        <ul className="text-sm text-slate-600 space-y-2 list-disc pl-5">
          {APPROVAL_TERMS.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
        <label className="flex items-start gap-2 mt-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              if (e.target.checked) setTermsError(false);
            }}
            className="mt-0.5 h-4 w-4 accent-emerald-600"
          />
          <span className="text-sm font-medium">
            Li e aceito os termos acima.
          </span>
        </label>
        {termsError && (
          <p className="text-[12px] text-red-600 mt-2">
            Para aprovar, você precisa marcar que leu e aceita os termos.
          </p>
        )}
      </div>

      {/* Aprovar */}
      <form
        action={clientApprove}
        onSubmit={(e) => {
          if (!accepted) {
            e.preventDefault();
            setTermsError(true);
          }
        }}
      >
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="quantity" value={totalQty} />
        <input type="hidden" name="slotQuantities" value={slotQuantitiesJSON} />
        <input type="hidden" name="paymentMethod" value={method} />
        <input type="hidden" name="paymentOption" value={paymentOption} />
        <input type="hidden" name="accepted" value={accepted ? "1" : ""} />

        {receiptRelevant && (
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="block text-sm font-medium mb-1">
              Comprovante do pagamento{" "}
              {method === "PIX" ? "(PIX)" : "(cartão)"}{" "}
              <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Se quiser, anexe o comprovante (foto ou PDF) — ajuda a agilizar a
              confirmação, mas não é obrigatório.
            </p>
            <input
              type="file"
              name="receipt"
              accept=".pdf,image/png,image/jpeg,image/webp"
              className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-white file:text-sm"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={belowMin}
          className="w-full bg-orange text-white py-3 font-display lowercase tracking-tight hover:bg-orange-2 transition-colors disabled:opacity-50"
        >
          ✓ Aprovar cardápio
        </button>
        {belowMin && (
          <p className="text-[11px] text-red-500 mt-1 text-center">
            O pedido mínimo é de {MIN_APPROVAL_MEALS} refeições. Faltam {missing} —
            aumente a quantidade em qualquer outro dia para aprovar.
          </p>
        )}
      </form>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setPanel(panel === "change" ? "none" : "change")}
          className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium hover:bg-slate-50"
        >
          Solicitar alteração
        </button>
        <button
          type="button"
          onClick={() => setPanel(panel === "reject" ? "none" : "reject")}
          className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
        >
          Reprovar
        </button>
      </div>

      {panel === "change" && (
        <form action={clientRequestChange} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm font-medium">O que você gostaria de alterar?</label>
          <textarea
            name="note"
            required
            rows={3}
            placeholder="Ex.: trocar o frango de terça, sem cenoura..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm font-medium">
            Enviar solicitação
          </button>
        </form>
      )}

      {panel === "reject" && (
        <form action={clientReject} className="space-y-2">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm font-medium">Qual o motivo da reprovação?</label>
          <textarea
            name="note"
            required
            rows={3}
            placeholder="Conte o motivo para podermos melhorar."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium">
            Confirmar reprovação
          </button>
        </form>
      )}
    </div>
  );
}
