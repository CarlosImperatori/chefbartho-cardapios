"use client";

import { useActionState } from "react";
import { sendApprovalLink, type SendState } from "../actions";

const initial: SendState = {};

export default function SendLinkButtons({
  menuId,
  hasEmail,
}: {
  menuId: string;
  hasEmail: boolean;
}) {
  const [state, action, pending] = useActionState(sendApprovalLink, initial);

  return (
    <div className="space-y-2">
      <form action={action}>
        <input type="hidden" name="menuId" value={menuId} />
        <input type="hidden" name="channel" value="email" />
        <button
          type="submit"
          disabled={pending || !hasEmail}
          title={hasEmail ? "" : "Cliente sem e-mail"}
          className="rounded-lg border border-slate-300 text-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          Enviar por e-mail
        </button>
      </form>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-600">{state.ok}</p>}
    </div>
  );
}
