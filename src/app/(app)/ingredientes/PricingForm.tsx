"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { MACRO_GROUPS } from "@/lib/constants";
import { savePricing } from "./actions";

// Formulário controlado: fixa os valores digitados (não reseta ao salvar) e
// confirma o salvamento. Os valores valem para os próximos cardápios gerados.
export default function PricingForm({
  fixedExpense,
  priceFactor,
  defaultGrams,
}: {
  fixedExpense: number;
  priceFactor: number;
  defaultGrams: Record<string, number>;
}) {
  const [fe, setFe] = useState(String(fixedExpense));
  const [pf, setPf] = useState(String(priceFactor));
  const [grams, setGrams] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      MACRO_GROUPS.map((g) => [g.value, defaultGrams[g.value] ? String(defaultGrams[g.value]) : ""]),
    ),
  );
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);

  const submit = () => {
    setSaved(false);
    const fd = new FormData();
    fd.set("fixedExpense", fe);
    fd.set("priceFactor", pf);
    for (const g of MACRO_GROUPS) fd.set(`grams_${g.value}`, grams[g.value] ?? "");
    start(async () => {
      await savePricing(fd);
      setSaved(true);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-sm font-medium mb-1">Despesa fixa / refeição (R$)</label>
          <input
            inputMode="decimal"
            value={fe}
            onChange={(e) => { setFe(e.target.value); setSaved(false); }}
            className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Fator de precificação</label>
          <input
            inputMode="decimal"
            value={pf}
            onChange={(e) => { setPf(e.target.value); setSaved(false); }}
            className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Gramatura padrão por grupo (g)</label>
        <div className="flex flex-wrap gap-3">
          {MACRO_GROUPS.map((g) => (
            <div key={g.value}>
              <span className="block text-[11px] text-slate-500 mb-0.5">{g.label}</span>
              <input
                inputMode="numeric"
                placeholder="—"
                value={grams[g.value] ?? ""}
                onChange={(e) => {
                  setGrams((prev) => ({ ...prev, [g.value]: e.target.value }));
                  setSaved(false);
                }}
                className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="button" onClick={submit} disabled={pending}>
          {pending ? "Salvando…" : "Salvar precificação"}
        </Button>
        {saved && <span className="text-sm text-emerald-600">✓ Salvo!</span>}
      </div>
    </div>
  );
}
