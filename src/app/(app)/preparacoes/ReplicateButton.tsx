"use client";

import { useActionState } from "react";
import { replicateIngredientsToPreparations, type ReplicateResult } from "./actions";
import { Button } from "@/components/ui";

const initial: ReplicateResult = {};

export default function ReplicateButton() {
  const [state, action, pending] = useActionState(replicateIngredientsToPreparations, initial);
  return (
    <form action={action} className="flex items-center gap-3">
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Replicando…" : "⟳ Replicar ingredientes em preparações"}
      </Button>
      {state.ok && (
        <span className="text-sm text-emerald-700">
          {state.created} criada(s){state.skipped ? ` · ${state.skipped} já existia(m)` : ""}.
        </span>
      )}
    </form>
  );
}
