"use client";

import { useState, useTransition } from "react";
import { setRecipeQtyAction } from "../actions";

// Quantidade de porções de UMA receita. Grava ao sair do campo.
export default function RecipeQtyInput({
  menuId,
  recipeIndex,
  quantity,
  disabled,
}: {
  menuId: string;
  recipeIndex: number;
  quantity: number;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(String(quantity ?? 0));
  const [pending, start] = useTransition();

  const save = () => {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setValue(String(quantity ?? 0));
      return;
    }
    if (parsed === quantity) return;
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("recipeIndex", String(recipeIndex));
    fd.set("quantity", String(parsed));
    start(async () => {
      await setRecipeQtyAction(fd);
    });
  };

  return (
    <input
      type="number"
      min={0}
      inputMode="numeric"
      value={value}
      disabled={pending || disabled}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
      title="Quantidade de porções desta receita"
    />
  );
}
