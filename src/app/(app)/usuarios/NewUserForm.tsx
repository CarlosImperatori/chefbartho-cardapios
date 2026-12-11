"use client";

import { useActionState, useEffect, useRef } from "react";
import { createUser, type FormState } from "./actions";
import { Button } from "@/components/ui";
import { ROLES } from "@/lib/constants";

const initial: FormState = {};

export default function NewUserForm() {
  const [state, action, pending] = useActionState(createUser, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form
      ref={formRef}
      action={action}
      className="grid sm:grid-cols-2 gap-3 items-end"
    >
      <div>
        <label className="block text-sm font-medium mb-1">Nome</label>
        <input
          name="name"
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">E-mail</label>
        <input
          name="email"
          type="email"
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Senha</label>
        <input
          name="password"
          type="text"
          required
          minLength={6}
          placeholder="mín. 6 caracteres"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Perfil</label>
        <select
          name="role"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      {state.error && (
        <p className="sm:col-span-2 text-sm text-red-600">{state.error}</p>
      )}
      {state.ok && (
        <p className="sm:col-span-2 text-sm text-emerald-600">
          Usuário criado com sucesso.
        </p>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Adicionar usuário"}
        </Button>
      </div>
    </form>
  );
}
