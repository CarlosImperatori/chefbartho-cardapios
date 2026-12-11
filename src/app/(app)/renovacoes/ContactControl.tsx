"use client";

import { useState, useTransition } from "react";
import { setRenewalContact } from "./actions";

// Data de hoje em "yyyy-mm-dd" no fuso local do navegador.
function todayStr() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export default function ContactControl({
  clientId,
  contactedAt,
}: {
  clientId: string;
  // "yyyy-mm-dd" se já houve contato neste ciclo; null caso contrário.
  contactedAt: string | null;
}) {
  const [pending, start] = useTransition();
  const [date, setDate] = useState(contactedAt ?? todayStr());

  return (
    <div className="flex items-center gap-1.5">
      <input
        type="date"
        value={date}
        disabled={pending}
        onChange={(e) => setDate(e.target.value)}
        className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm disabled:opacity-50"
        aria-label="Data do contato"
      />
      <button
        type="button"
        disabled={pending || !date}
        onClick={() =>
          start(async () => {
            await setRenewalContact(clientId, date);
          })
        }
        className="rounded-lg bg-slate-800 text-white hover:bg-slate-900 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        {contactedAt ? "Atualizar" : "Marcar contato"}
      </button>
      {contactedAt && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setRenewalContact(clientId, null);
            })
          }
          className="rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 px-2 py-1.5 text-sm disabled:opacity-50"
          aria-label="Remover contato"
          title="Remover contato"
        >
          ✕
        </button>
      )}
    </div>
  );
}
