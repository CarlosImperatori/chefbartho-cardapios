"use client";

import { useState, useTransition } from "react";
import { PRODUCTION_STATUS } from "@/lib/constants";
import { setProductionStatus } from "./actions";

export default function StatusControl({
  kind,
  id,
  current,
  currentNote = "",
}: {
  kind: "menu" | "order";
  id: string;
  current: string;
  currentNote?: string;
}) {
  const [sel, setSel] = useState(current);
  const [note, setNote] = useState(currentNote);
  const [pending, start] = useTransition();

  const apply = (status: string, awaitingNote = "") =>
    start(async () => {
      await setProductionStatus(kind, id, status, awaitingNote);
    });

  const onSelect = (value: string) => {
    setSel(value);
    // Aguardando produto exige preencher o que está aguardando: mostra a caixa
    // e só grava ao clicar em Salvar. Os demais status gravam na hora.
    if (value === "AGUARDANDO_PRODUTO") return;
    apply(value, "");
  };

  return (
    <div className="space-y-2">
      <select
        value={sel}
        disabled={pending}
        onChange={(e) => onSelect(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-medium disabled:opacity-50"
        aria-label="Status de produção"
      >
        {PRODUCTION_STATUS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>

      {sel === "AGUARDANDO_PRODUTO" && (
        <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 p-2">
          <label className="block text-[11px] font-semibold text-red-800">
            O que está aguardando? *
          </label>
          <textarea
            value={note}
            rows={2}
            disabled={pending}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex.: aguardando chegar o frango"
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm disabled:opacity-50"
          />
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={pending || !note.trim()}
              onClick={() => apply("AGUARDANDO_PRODUTO", note)}
              className="rounded-md bg-slate-800 text-white px-2.5 py-1 text-xs font-medium hover:bg-slate-900 disabled:opacity-50"
            >
              Salvar
            </button>
            {current !== "AGUARDANDO_PRODUTO" && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setSel(current);
                  setNote(currentNote);
                }}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs disabled:opacity-50"
              >
                Cancelar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
