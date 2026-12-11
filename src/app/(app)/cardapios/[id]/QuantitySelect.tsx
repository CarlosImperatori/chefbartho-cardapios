"use client";

import { useState, useTransition } from "react";
import { MEAL_QUANTITIES } from "@/lib/constants";
import { formatBRL, round2 } from "@/lib/pricing";
import { uniformPlanTotal } from "@/lib/slots";
import { setMenuQuantity } from "../actions";

export default function QuantitySelect({
  menuId,
  current,
  slotUnits,
  disabled,
}: {
  menuId: string;
  current: number;
  // Preço de cada marmita por dia/refeição (ordenado por dia, refeição).
  slotUnits: number[];
  disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  const [manual, setManual] = useState(
    MEAL_QUANTITIES.includes(current as never) ? "" : String(current),
  );

  const choose = (q: number) => {
    if (!q || q < 1) return;
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("quantity", String(q));
    start(async () => {
      await setMenuQuantity(fd);
    });
  };

  const manualQty = Math.floor(Number(manual));
  const manualValid = Number.isFinite(manualQty) && manualQty >= 1 && manualQty <= 999;
  const manualTotal = manualValid ? uniformPlanTotal(slotUnits, manualQty).total : 0;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {MEAL_QUANTITIES.map((q) => {
          const total = uniformPlanTotal(slotUnits, q).total;
          const each = q ? round2(total / q) : 0;
          return (
            <button
              key={q}
              type="button"
              disabled={pending || disabled}
              onClick={() => choose(q)}
              className={`flex-1 rounded-lg border px-2 py-2 text-center transition disabled:opacity-50 ${
                q === current
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-slate-300 hover:bg-slate-50"
              }`}
            >
              <div className="text-xs text-slate-500">{q} ref.</div>
              <div className="font-semibold text-sm">{formatBRL(total)}</div>
              <div className="text-[10px] text-slate-500">{formatBRL(each)}/refeição</div>
            </button>
          );
        })}
      </div>

      {/* Quantidade manual — desconto por volume conforme o total (28 = 3%, 42 = 5%) */}
      <div className="flex items-end gap-2 pt-1">
        <div className="flex-1">
          <label className="block text-[11px] text-slate-500 mb-0.5">
            Outra quantidade
          </label>
          <input
            type="number"
            min={1}
            max={999}
            inputMode="numeric"
            value={manual}
            disabled={disabled}
            onChange={(e) => setManual(e.target.value)}
            placeholder="ex.: 20"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          disabled={pending || disabled || !manualValid}
          onClick={() => choose(manualQty)}
          className="rounded-lg bg-orange text-white px-3 py-2 text-sm font-display lowercase tracking-tight hover:bg-orange-2 disabled:opacity-50"
        >
          aplicar
        </button>
      </div>
      {manualValid && (
        <p className="text-[11px] text-slate-500">
          {manualQty} refeições = <strong>{formatBRL(manualTotal)}</strong> ·{" "}
          {formatBRL(round2(manualTotal / manualQty))}/refeição
        </p>
      )}
    </div>
  );
}
