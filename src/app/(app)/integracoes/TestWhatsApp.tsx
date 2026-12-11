"use client";

import { useActionState } from "react";
import { sendTestWhatsApp, type TestState } from "./actions";
import { Button } from "@/components/ui";

const initial: TestState = {};

export default function TestWhatsApp() {
  const [state, action, pending] = useActionState(sendTestWhatsApp, initial);
  return (
    <form action={action} className="mt-4 pt-4 border-t border-slate-100 space-y-2">
      <label className="block text-sm font-medium">Enviar mensagem de teste</label>
      <div className="flex flex-wrap gap-2">
        <input
          name="phone"
          placeholder="(00) 00000-0000"
          className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Enviando..." : "Enviar teste"}
        </Button>
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-600">{state.ok}</p>}
    </form>
  );
}
