"use client";

import { useState, useTransition } from "react";
import { setItemGrams } from "../actions";

// Campo de gramatura da dieta para um item; grava ao sair do campo (blur/Enter).
export default function ItemGramsInput({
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
  // O componente é remontado (via key={...grams} na página) quando a gramatura
  // do servidor muda, então o estado inicial já reflete o valor atual.
  const [value, setValue] = useState(String(grams ?? 0));
  const [pending, start] = useTransition();

  const save = () => {
    const parsed = Number(value.replace(",", "."));
    // Valor vazio/inválido/negativo: descarta a edição e restaura o valor atual
    // (evita gravar 0 e "voltar" para a gramatura padrão da preparação).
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
      await setItemGrams(fd);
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
        className="w-16 rounded-md border border-slate-200 px-1.5 py-1 text-xs text-right disabled:opacity-50"
        title="Gramatura da dieta"
      />
      <span className="text-[10px] text-slate-400">g</span>
    </div>
  );
}
