"use client";

import { useState, useTransition } from "react";
import { setClientName } from "../actions";

// Edita o nome do cliente APENAS nesta dieta (não altera o cadastro do cliente).
export default function ClientNameEditor({
  menuId,
  displayName,
  baseName,
  overridden,
  disabled,
}: {
  menuId: string;
  displayName: string; // nome que aparece (override ou cadastro)
  baseName: string; // nome do cadastro do cliente
  overridden: boolean; // se há override ativo
  disabled?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(displayName);
  const [pending, start] = useTransition();

  const save = (name: string) =>
    start(async () => {
      await setClientName(menuId, name);
      setEditing(false);
    });

  if (!editing) {
    return (
      <div className="mb-4 text-sm text-slate-600">
        Nome nesta dieta: <strong>{displayName}</strong>
        {overridden && (
          <span className="text-slate-400"> · cadastro: {baseName}</span>
        )}
        {!disabled && (
          <button
            type="button"
            onClick={() => {
              setValue(displayName);
              setEditing(true);
            }}
            title="Alterar o nome só nesta dieta"
            className="ml-2 text-xs text-emerald-700 hover:underline"
          >
            ✎ alterar
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <input
        autoFocus
        value={value}
        maxLength={120}
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm w-64"
        placeholder="Nome do cliente nesta dieta"
      />
      <button
        type="button"
        disabled={pending || !value.trim()}
        onClick={() => save(value)}
        className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        Salvar
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setValue(displayName);
          setEditing(false);
        }}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
      >
        Cancelar
      </button>
      {overridden && (
        <button
          type="button"
          disabled={pending}
          onClick={() => save("")}
          className="text-xs text-slate-500 hover:underline disabled:opacity-50"
          title={`Voltar ao nome do cadastro (${baseName})`}
        >
          usar nome do cadastro
        </button>
      )}
      <span className="text-[11px] text-slate-400 w-full">
        Vale só para esta dieta — não altera o cadastro do cliente.
      </span>
    </div>
  );
}
