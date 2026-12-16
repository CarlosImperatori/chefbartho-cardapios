"use client";

import { useActionState, useEffect, useRef } from "react";
import { createNutritionist, type FormState } from "./actions";
import { Button } from "@/components/ui";

const initial: FormState = {};

export default function NewNutritionistForm() {
  const [state, action, pending] = useActionState(createNutritionist, initial);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state.ok]);

  return (
    <form ref={ref} action={action} className="grid sm:grid-cols-2 gap-3">
      <div>
        <label className="block text-sm font-medium mb-1">Nome *</label>
        <input name="name" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">CRMV (registro)</label>
        <input name="crn" placeholder="Ex.: CRMV-SP 12345" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">WhatsApp / Telefone</label>
        <input name="phone" placeholder="(00) 00000-0000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">E-mail</label>
        <input name="email" type="email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      {state.error && <p className="sm:col-span-2 text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="sm:col-span-2 text-sm text-emerald-600">Veterinário cadastrado.</p>}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Cadastrar nutricionista"}</Button>
      </div>
    </form>
  );
}
