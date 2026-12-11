"use client";

import { useState, useTransition } from "react";
import { setSlotQuantity } from "../actions";

// Quantidade de marmitas de um dia/refeição. Grava ao sair do campo (blur) ou Enter.
export default function SlotQtyInput({
  menuId,
  dayOfWeek,
  mealType,
  quantity,
  disabled,
}: {
  menuId: string;
  dayOfWeek: number;
  mealType: string;
  quantity: number;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(String(quantity));
  const [pending, start] = useTransition();

  const commit = () => {
    const q = Math.floor(Number(value));
    if (!Number.isFinite(q) || q < 0 || q > 999 || q === quantity) {
      setValue(String(quantity));
      return;
    }
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("dayOfWeek", String(dayOfWeek));
    fd.set("mealType", mealType);
    fd.set("quantity", String(q));
    start(async () => {
      await setSlotQuantity(fd);
    });
  };

  return (
    <input
      type="number"
      min={0}
      max={999}
      inputMode="numeric"
      value={value}
      disabled={disabled || pending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className="w-16 rounded-md border border-slate-300 px-2 py-1 text-sm text-center disabled:opacity-50"
      title="Marmitas neste dia/refeição (0 = não quer)"
    />
  );
}
