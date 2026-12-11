"use client";

import { useActionState, useState } from "react";
import { sendWhatsAppMessage, type SendState } from "../actions";

const initial: SendState = {};

// Painel de envio por WhatsApp: escolhe o canal (oficial Cloud API ou não oficial
// ChatPro), com a mensagem já preenchida (link do cardápio) e editável.
export default function WhatsAppSender({
  menuId,
  hasPhone,
  defaultMessage,
  officialAvailable,
  chatproAvailable,
}: {
  menuId: string;
  hasPhone: boolean;
  defaultMessage: string;
  officialAvailable: boolean;
  chatproAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState(
    officialAvailable ? "oficial" : "naooficial",
  );
  const [message, setMessage] = useState(defaultMessage);
  const [state, action, pending] = useActionState(sendWhatsAppMessage, initial);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!hasPhone}
        title={hasPhone ? "" : "Cliente sem telefone"}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
      >
        <span aria-hidden>🟢</span> Enviar por WhatsApp
      </button>
    );
  }

  return (
    <form action={action} className="space-y-2 rounded-xl border border-slate-200 p-3 bg-slate-50">
      <input type="hidden" name="menuId" value={menuId} />

      <div>
        <span className="block text-xs font-medium text-slate-600 mb-1">Enviar por</span>
        <div className="flex flex-wrap gap-3 text-sm">
          <label className={`flex items-center gap-1.5 ${officialAvailable ? "" : "opacity-50"}`}>
            <input
              type="radio"
              name="channel"
              value="oficial"
              checked={channel === "oficial"}
              onChange={() => setChannel("oficial")}
              disabled={!officialAvailable}
            />
            API oficial (Meta)
          </label>
          <label className={`flex items-center gap-1.5 ${chatproAvailable ? "" : "opacity-50"}`}>
            <input
              type="radio"
              name="channel"
              value="naooficial"
              checked={channel === "naooficial"}
              onChange={() => setChannel("naooficial")}
              disabled={!chatproAvailable}
            />
            Não oficial (ChatPro)
          </label>
        </div>
      </div>

      <div>
        <span className="block text-xs font-medium text-slate-600 mb-1">Mensagem</span>
        <textarea
          name="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          placeholder="Escreva a mensagem…"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-600">
        <input type="checkbox" name="markSent" defaultChecked />
        Marcar o cardápio como “Enviado”
      </label>

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending || !hasPhone || (!officialAvailable && !chatproAvailable)}
          className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          {pending ? "Enviando…" : "Enviar"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-white"
        >
          Cancelar
        </button>
      </div>

      {!officialAvailable && !chatproAvailable && (
        <p className="text-xs text-amber-700">
          Nenhum canal configurado. Configure o WhatsApp em Integrações.
        </p>
      )}
      {channel === "oficial" && (
        <p className="text-[11px] text-slate-400">
          API oficial: texto livre só funciona se o cliente falou nas últimas 24h;
          fora disso a Meta exige um template aprovado.
        </p>
      )}
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-600">{state.ok}</p>}
    </form>
  );
}
