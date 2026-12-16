"use client";

import { useActionState, useRef } from "react";
import { importIngredients, type ImportState } from "./actions";
import { MACRO_GROUPS } from "@/lib/constants";
import { Button } from "@/components/ui";

const initial: ImportState = {};

// Por padrão vêm marcados todos os grupos EXCETO Proteína (caso comum: trazer
// carboidratos, legumes e leguminosos de outra loja).
const DEFAULT_CHECKED: Record<string, boolean> = {
  PROTEINA: false,
  CARBOIDRATO: true,
  LEGUMINOSOS: true,
  LEGUMES: true,
};

export default function ImportIngredientsForm() {
  const [state, action, pending] = useActionState(importIngredients, initial);
  const ref = useRef<HTMLFormElement>(null);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <div>
        <label className="block text-sm font-medium mb-1">Planilha (CSV exportado em Ingredientes)</label>
        <input
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-white file:text-sm"
        />
      </div>
      <div>
        <p className="text-sm font-medium mb-1">Importar quais grupos?</p>
        <div className="flex flex-wrap gap-4">
          {MACRO_GROUPS.map((g) => (
            <label key={g.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={`g_${g.value}`} defaultChecked={DEFAULT_CHECKED[g.value] ?? true} />
              {g.label}
            </label>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Atualiza pelo <strong>nome + grupo</strong>: se o ingrediente já existir, os valores são
        atualizados; senão, é criado. Os grupos desmarcados são ignorados.
      </p>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && (
        <p className="text-sm text-emerald-700">
          Importação concluída: <strong>{state.created}</strong> criado(s),{" "}
          <strong>{state.updated}</strong> atualizado(s)
          {state.skipped ? <> · {state.skipped} ignorado(s)</> : null}.
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Importando..." : "⬆ Importar planilha"}
      </Button>
    </form>
  );
}
