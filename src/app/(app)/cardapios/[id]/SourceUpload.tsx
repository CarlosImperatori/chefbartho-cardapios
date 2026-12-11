"use client";

import { useActionState } from "react";
import { uploadSourceFile, type UploadState } from "../actions";

const initial: UploadState = {};

export default function SourceUpload({ menuId }: { menuId: string }) {
  const [state, action, pending] = useActionState(uploadSourceFile, initial);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="menuId" value={menuId} />
      <input
        type="file"
        name="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        required
        className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "Enviando..." : "Anexar arquivo"}
      </button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="w-full text-sm text-emerald-600">Arquivo anexado.</p>}
    </form>
  );
}
