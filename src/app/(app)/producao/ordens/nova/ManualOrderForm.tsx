"use client";

import { useState } from "react";
import { WEEK_DAYS, MEAL_TYPES } from "@/lib/constants";
import { Button } from "@/components/ui";
import { createManualOrder } from "../actions";

interface Row {
  dayOfWeek: number;
  mealType: string;
  dish: string;
  grams: string;
}

const newRow = (): Row => ({
  dayOfWeek: 0,
  mealType: "ALMOCO",
  dish: "",
  grams: "",
});

export default function ManualOrderForm() {
  const [rows, setRows] = useState<Row[]>([newRow()]);

  function update(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }
  function add() {
    setRows((rs) => [...rs, newRow()]);
  }
  function addDay() {
    // adiciona os 4 grupos de um dia de uma vez (linhas em branco)
    setRows((rs) => [...rs, newRow(), newRow(), newRow(), newRow()]);
  }
  function remove(i: number) {
    setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : rs));
  }

  const itemsJson = JSON.stringify(
    rows.map((r) => ({
      dayOfWeek: r.dayOfWeek,
      mealType: r.mealType,
      dish: r.dish,
      grams: Number(r.grams) || 0,
    })),
  );

  const inputCls =
    "rounded-lg border border-slate-300 px-3 py-2 text-sm w-full";

  return (
    <form action={createManualOrder} className="space-y-6">
      <input type="hidden" name="items" value={itemsJson} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium mb-1">
            Nome do cliente *
          </label>
          <input name="clientName" required className={inputCls} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Origem</label>
          <input
            name="source"
            defaultValue="Chef Bartho"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">
            Data de entrega *
          </label>
          <input type="date" name="deliveryDate" required className={inputCls} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Observação</label>
          <input name="note" className={inputCls} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Refeição</label>
          <select name="mealType" defaultValue="" className={inputCls}>
            <option value="">—</option>
            {MEAL_TYPES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">
            Qtd. de marmitas
          </label>
          <input
            type="number"
            min="0"
            step="1"
            name="quantity"
            placeholder="opcional"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <h2 className="font-semibold">Pratos da dieta</h2>
            <p className="text-xs text-slate-500">
              Opcional. Sem pratos, a ordem entra no kanban só para acompanhar a
              produção (sem etiquetas).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={add}
              className="rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-3 py-1.5 text-sm font-medium"
            >
              + Prato
            </button>
            <button
              type="button"
              onClick={addDay}
              className="rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-3 py-1.5 text-sm font-medium"
            >
              + Dia (4 pratos)
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="hidden sm:grid grid-cols-[7rem_7rem_1fr_7rem_2rem] gap-2 px-1 text-xs font-medium text-slate-500">
            <span>Dia</span>
            <span>Refeição</span>
            <span>Prato</span>
            <span>Gramas</span>
            <span></span>
          </div>
          {rows.map((r, i) => (
            <div
              key={i}
              className="grid grid-cols-2 sm:grid-cols-[7rem_7rem_1fr_7rem_2rem] gap-2"
            >
              <select
                value={r.dayOfWeek}
                onChange={(e) =>
                  update(i, { dayOfWeek: Number(e.target.value) })
                }
                className={inputCls}
              >
                {WEEK_DAYS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
              <select
                value={r.mealType}
                onChange={(e) => update(i, { mealType: e.target.value })}
                className={inputCls}
              >
                <option value="ALMOCO">Almoço</option>
                <option value="JANTAR">Jantar</option>
              </select>
              <input
                value={r.dish}
                onChange={(e) => update(i, { dish: e.target.value })}
                placeholder="Ex.: Frango grelhado"
                className={`${inputCls} col-span-2 sm:col-span-1`}
              />
              <input
                type="number"
                min="0"
                step="1"
                value={r.grams}
                onChange={(e) => update(i, { grams: e.target.value })}
                placeholder="g"
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="text-slate-400 hover:text-red-600 text-lg"
                aria-label="Remover prato"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="submit">Salvar dieta</Button>
      </div>
    </form>
  );
}
