"use client";

import { useActionState } from "react";
import { generateFromSource, type ReadSourceState } from "../actions";
import { Button } from "@/components/ui";

const initial: ReadSourceState = {};

// Lê o PDF/foto/texto recebido (IA) e gera o cardápio a partir da dieta.
export default function GenerateFromSourceButton({
  menuId,
  disabled,
}: {
  menuId: string;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(generateFromSource, initial);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="menuId" value={menuId} />
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "Lendo a dieta…" : "🤖 Ler e gerar cardápio (IA)"}
      </Button>
      {state.error && (
        <p className="text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
          {state.ok}
        </p>
      )}
    </form>
  );
}
