"use client";

import { useEffect, useState } from "react";

export default function CopyLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  // Inicia com o caminho relativo (igual no servidor e no cliente) e só
  // promove para a URL absoluta após a montagem, evitando hydration mismatch.
  const [url, setUrl] = useState(`/aprovar/${token}`);

  useEffect(() => {
    setUrl(`${window.location.origin}/aprovar/${token}`);
  }, [token]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-slate-50"
      />
      <button
        type="button"
        onClick={copy}
        className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-medium hover:bg-emerald-700"
      >
        {copied ? "Copiado!" : "Copiar link"}
      </button>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
      >
        Abrir
      </a>
    </div>
  );
}
