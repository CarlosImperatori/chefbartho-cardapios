"use client";

import { useState, useTransition } from "react";
import { setRecipeGrams } from "../actions";

// Gramatura de um ingrediente da receita (Chef). Grava ao sair do campo.
export default function RecipeGramsInput({
  menuId,
  itemId,
  grams,
  disabled,
}: {
  menuId: string;
  itemId: string;
  grams: number;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(String(grams ?? 0));
  const [pending, start] = useTransition();

  const save = () => {
    const parsed = Number(value.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setValue(String(grams ?? 0));
      return;
    }
    if (parsed === grams) return;
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("itemId", itemId);
    fd.set("grams", String(parsed));
    start(async () => {
      await setRecipeGrams(fd);
    });
  };

  return (
    <div className="flex items-center gap-1">
      <input
        type="text"
        inputMode="decimal"
        value={value}
        disabled={pending || disabled}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="w-20 rounded-md border border-slate-200 px-2 py-1 text-sm text-right disabled:opacity-50"
        title="Gramatura por porção"
      />
      <span className="text-xs text-slate-400">g</span>
    </div>
  );
}
