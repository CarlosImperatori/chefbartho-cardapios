"use client";

import { useState, useTransition } from "react";
import {
  ATTENDANT_MAX_DISCOUNT_PCT,
  ADMIN_MAX_DISCOUNT_PCT,
  PIX_DISCOUNT_PCT,
} from "@/lib/constants";
import { setNegotiatedDiscount, approveDiscount, rejectDiscount } from "../actions";

export default function DiscountCard({
  menuId,
  userRole,
  negotiatedPct,
  requestedPct,
  locked,
}: {
  menuId: string;
  userRole: string;
  negotiatedPct: number;
  requestedPct: number;
  locked: boolean;
}) {
  const isAdmin = userRole === "ADMIN";
  const [pending, start] = useTransition();
  const [value, setValue] = useState(String(requestedPct || negotiatedPct || 0));

  const desired = Math.max(0, Number(value) || 0);
  const willRequest = !isAdmin && desired > ATTENDANT_MAX_DISCOUNT_PCT;

  const save = () => {
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("negotiatedPct", String(desired));
    start(async () => {
      await setNegotiatedDiscount(fd);
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Desconto aplicado a <strong>Crédito, VA e VR</strong>. No <strong>PIX</strong>,
        o desconto negociado <strong>soma</strong> com o desconto do PIX ({PIX_DISCOUNT_PCT}%).
      </p>

      {/* Solicitação pendente */}
      {requestedPct > 0 &&
        (isAdmin ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p className="font-medium">
              🔔 Atendente solicitou {requestedPct}% de desconto.
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Aplicado atualmente: {negotiatedPct}%.
            </p>
            <div className="flex gap-2 mt-2">
              <form action={approveDiscount}>
                <input type="hidden" name="menuId" value={menuId} />
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-medium hover:bg-emerald-700"
                >
                  Aprovar {requestedPct}%
                </button>
              </form>
              <form action={rejectDiscount}>
                <input type="hidden" name="menuId" value={menuId} />
                <button
                  type="submit"
                  className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Recusar
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            ⏳ Desconto de {requestedPct}% solicitado — aguardando aprovação do
            administrador. Aplicado por enquanto: {negotiatedPct}%.
          </div>
        ))}

      <div className="flex items-end gap-2">
        <div>
          <label className="block text-sm font-medium mb-1">Desconto (%)</label>
          <input
            type="number"
            min={0}
            max={ADMIN_MAX_DISCOUNT_PCT}
            step={1}
            value={value}
            disabled={locked || pending}
            onChange={(e) => setValue(e.target.value)}
            className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={locked || pending}
          className="rounded-lg bg-orange text-white px-4 py-2 text-sm font-display lowercase tracking-tight hover:bg-orange-2 disabled:opacity-50"
        >
          {willRequest ? "solicitar autorização" : "salvar desconto"}
        </button>
      </div>

      {isAdmin ? (
        <p className="text-xs text-slate-500">Administrador: até {ADMIN_MAX_DISCOUNT_PCT}%.</p>
      ) : willRequest ? (
        <p className="text-xs text-amber-700">
          ⚠️ Você aplica até {ATTENDANT_MAX_DISCOUNT_PCT}%. Ao salvar, os{" "}
          {ATTENDANT_MAX_DISCOUNT_PCT}% são aplicados e {desired}% ficam como
          solicitação para o administrador aprovar.
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Atendente: até {ATTENDANT_MAX_DISCOUNT_PCT}%. Acima disso, é enviado para
          aprovação do administrador.
        </p>
      )}

      {!locked ? null : (
        <p className="text-xs text-slate-400">
          Cardápio bloqueado — libere a edição para alterar o desconto.
        </p>
      )}
    </div>
  );
}
