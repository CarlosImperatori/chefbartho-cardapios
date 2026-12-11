"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { setInternalNote } from "../actions";

// Observação interna (para a produção). Grava e aparece só na ficha de produção.
export default function InternalNote({
  menuId,
  initial,
}: {
  menuId: string;
  initial: string;
}) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const save = () => {
    const fd = new FormData();
    fd.set("menuId", menuId);
    fd.set("internalNote", value);
    start(async () => {
      await setInternalNote(fd);
      setSaved(true);
    });
  };

  return (
    <div>
      <textarea
        value={value}
        rows={3}
        maxLength={2000}
        disabled={pending}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        placeholder="Ex.: separar sem cebola; entregar na portaria; cliente pediu tempero extra..."
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <div className="mt-2 flex items-center gap-3">
        <Button type="button" onClick={save} disabled={pending}>
          Salvar observação
        </Button>
        {saved && !pending && (
          <span className="text-xs text-emerald-700">Salvo ✓</span>
        )}
      </div>
    </div>
  );
}
