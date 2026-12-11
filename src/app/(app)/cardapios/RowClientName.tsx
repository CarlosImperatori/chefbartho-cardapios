"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setClientName } from "./actions";

// Nome do cliente na lista de cardápios, com edição inline (vale só para a dieta,
// não altera o cadastro). Reusa a mesma ação da tela do cardápio.
export default function RowClientName({
  menuId,
  href,
  displayName,
  disabled,
}: {
  menuId: string;
  href: string;
  displayName: string;
  disabled?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(displayName);
  const [pending, start] = useTransition();

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <input
          autoFocus
          value={value}
          maxLength={120}
          disabled={pending}
          onChange={(e) => setValue(e.target.value)}
          className="rounded border border-slate-300 px-2 py-1 text-sm w-40"
        />
        <button
          type="button"
          disabled={pending || !value.trim()}
          onClick={() =>
            start(async () => {
              await setClientName(menuId, value);
              setEditing(false);
            })
          }
          className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
        >
          salvar
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setValue(displayName);
            setEditing(false);
          }}
          className="text-xs text-slate-500 hover:underline"
        >
          cancelar
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <Link href={href} className="text-emerald-700 hover:underline">
        {displayName}
      </Link>
      {!disabled && (
        <button
          type="button"
          onClick={() => {
            setValue(displayName);
            setEditing(true);
          }}
          title="Editar o nome só nesta dieta"
          className="text-xs text-slate-400 hover:text-emerald-700"
        >
          ✎
        </button>
      )}
    </span>
  );
}
