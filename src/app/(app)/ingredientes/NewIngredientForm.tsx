"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createIngredient, type FormState } from "./actions";
import { Button } from "@/components/ui";
import { MACRO_GROUPS, INGREDIENT_UNITS, unitInfo } from "@/lib/constants";
import { formatBRLFine } from "@/lib/pricing";

const initial: FormState = {};
const num = (v: string) => Number(v.replace(",", ".")) || 0;

export default function NewIngredientForm() {
  const [state, action, pending] = useActionState(createIngredient, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const [unit, setUnit] = useState("KG");
  const [price, setPrice] = useState("");
  const [net, setNet] = useState("");

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setUnit("KG");
      setPrice("");
      setNet("");
    }
  }, [state.ok]);

  const info = unitInfo(unit);
  const perUnit = num(net) > 0 ? num(price) / num(net) : 0;
  const cls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";

  return (
    <form ref={formRef} action={action} className="grid md:grid-cols-12 gap-3 items-end">
      <div className="md:col-span-3">
        <label className="block text-sm font-medium mb-1">Ingrediente</label>
        <input name="name" required className={cls} />
      </div>
      <div className="md:col-span-2">
        <label className="block text-sm font-medium mb-1">Grupo</label>
        <select name="group" required className={`${cls} bg-white`}>
          {MACRO_GROUPS.map((g) => (
            <option key={g.value} value={g.value}>{g.label}</option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="block text-sm font-medium mb-1">Unidade</label>
        <select
          name="unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          className={`${cls} bg-white`}
        >
          {INGREDIENT_UNITS.map((u) => (
            <option key={u.value} value={u.value}>{u.label}</option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="block text-sm font-medium mb-1">{info.priceLabel} (R$)</label>
        <input
          name="price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={cls}
        />
      </div>
      <div className="md:col-span-1">
        <label className="block text-sm font-medium mb-1" title="peso comprado">
          Peso bruto ({info.measure})
        </label>
        <input name="grossMeasure" inputMode="decimal" defaultValue="" className={cls} />
      </div>
      <div className="md:col-span-1">
        <label className="block text-sm font-medium mb-1" title="rendimento (divisor do valor)">
          Peso líquido ({info.measure})
        </label>
        <input
          name="netMeasure"
          inputMode="decimal"
          value={net}
          onChange={(e) => setNet(e.target.value)}
          className={cls}
        />
      </div>

      <div className="md:col-span-8 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="containsGluten" className="rounded" /> Contém glúten
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="containsLactose" className="rounded" /> Contém lactose
        </label>
        {perUnit > 0 && (
          <span className="text-sm text-slate-500">
            Valor da {info.recipe}:{" "}
            <strong className="text-slate-700">{formatBRLFine(perUnit)}</strong>
          </span>
        )}
      </div>

      {state.error && <p className="md:col-span-12 text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="md:col-span-12 text-sm text-emerald-600">Ingrediente adicionado.</p>}
      <div className="md:col-span-4">
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Adicionar ingrediente"}</Button>
      </div>
    </form>
  );
}
