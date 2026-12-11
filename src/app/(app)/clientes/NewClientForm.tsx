"use client";

import { useActionState, useEffect, useRef } from "react";
import { createClient, type FormState } from "./actions";
import { Button } from "@/components/ui";

const initial: FormState = {};

export default function NewClientForm() {
  const [state, action, pending] = useActionState(createClient, initial);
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
        <label className="block text-sm font-medium mb-1">WhatsApp / Telefone</label>
        <input name="phone" placeholder="(00) 00000-0000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">CPF / CNPJ</label>
        <input name="document" placeholder="CPF ou CNPJ (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">E-mail</label>
        <input name="email" type="email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div className="sm:col-span-2">
        <label className="block text-sm font-medium mb-1">Ingredientes restritos (separados por ;)</label>
        <input name="restrictions" placeholder="Ex.: Cenoura; Brócolis" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div className="flex gap-4 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="celiac" /> Celíaco (sem glúten)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="lactoseFree" /> Intolerante à lactose
        </label>
      </div>
      <div className="sm:col-span-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="firstPurchase" /> Primeira compra — exigir sinal de 20% antecipado
        </label>
        <p className="text-xs text-slate-400 mt-0.5 ml-6">
          Deixe <strong>desmarcado</strong> para quem já é cliente (não exige sinal).
        </p>
      </div>
      {state.error && <p className="sm:col-span-2 text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="sm:col-span-2 text-sm text-emerald-600">Cliente cadastrado.</p>}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Cadastrar cliente"}</Button>
      </div>
    </form>
  );
}
