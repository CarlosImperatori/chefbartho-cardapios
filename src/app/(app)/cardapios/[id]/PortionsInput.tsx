"use client";

import { useState, useTransition } from "react";
import { setPortions } from "../actions";

// Quantidade de porções (editável). Grava ao sair do campo.
export default function PortionsInput({
  menuId,
  quantity,
  disabled,
}: {
  menuId: string;
  quantity: number;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(String(quantity ?? 0));
  const [pending, start] = useTransition();

  const save = () => {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed < 1) {
      setValue(String(quantity ?? 0));
      return;
    }
    if (parsed === quantity) return;
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("quantity", String(parsed));
    start(async () => {
      await setPortions(fd);
    });
  };

  return (
    <input
      type="number"
      min={1}
      inputMode="numeric"
      value={value}
      disabled={pending || disabled}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
      title="Quantidade de porções"
    />
  );
}
