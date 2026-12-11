"use client";

import { useTransition } from "react";
import { swapMenuItem } from "../actions";

export default function MenuItemSelect({
  menuId,
  itemId,
  currentPrepId,
  options,
  disabled,
}: {
  menuId: string;
  itemId: string;
  currentPrepId: string;
  options: { id: string; name: string }[];
  disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <select
      defaultValue={currentPrepId}
      disabled={pending || disabled}
      onChange={(e) => {
        const fd = new FormData();
        fd.set("menuId", menuId);
        fd.set("itemId", itemId);
        fd.set("prepId", e.target.value);
        start(async () => {
          await swapMenuItem(fd);
        });
      }}
      className="w-full rounded-md border border-slate-200 px-1.5 py-1 text-sm bg-white disabled:opacity-50"
      title="Trocar prato"
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
