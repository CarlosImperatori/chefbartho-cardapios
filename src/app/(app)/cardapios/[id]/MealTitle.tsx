"use client";

import { useState, useTransition } from "react";
import { setMealLabel } from "../actions";

// Título editável da refeição (Almoço/Jantar) na grade do cardápio.
export default function MealTitle({
  menuId,
  meal,
  label,
  emoji,
  disabled,
}: {
  menuId: string;
  meal: "ALMOCO" | "JANTAR";
  label: string;
  emoji: string;
  disabled?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(label);
  const [pending, start] = useTransition();

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span>{emoji}</span>
        <input
          autoFocus
          value={value}
          maxLength={40}
          disabled={pending}
          onChange={(e) => setValue(e.target.value)}
          className="rounded-lg border border-slate-300 px-2 py-1 text-sm font-semibold w-44"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setMealLabel(menuId, meal, value);
              setEditing(false);
            })
          }
          className="rounded-lg bg-emerald-600 text-white px-2 py-1 text-xs font-medium disabled:opacity-50"
        >
          salvar
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setValue(label);
            setEditing(false);
          }}
          className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
        >
          cancelar
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span>
        {emoji} {label}
      </span>
      {!disabled && (
        <button
          type="button"
          onClick={() => {
            setValue(label);
            setEditing(true);
          }}
          title="Editar título da refeição"
          className="text-xs text-slate-400 hover:text-emerald-700"
        >
          ✎
        </button>
      )}
    </span>
  );
}
