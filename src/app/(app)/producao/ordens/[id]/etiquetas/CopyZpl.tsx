"use client";

import { useState } from "react";

export default function CopyZpl({
  text,
  label = "Copiar",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback: seleciona um textarea oculto
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-4 py-2 text-sm font-medium"
    >
      {copied ? "✓ Copiado!" : label}
    </button>
  );
}
