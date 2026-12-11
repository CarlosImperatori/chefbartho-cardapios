"use client";

import { useEffect, useRef, useState } from "react";

// Controla a orientação/tamanho da etiqueta e imprime direto no navegador.
// Como o CSS @page fixa o tamanho (e o Chrome trava o botão Paisagem/Retrato do
// diálogo), a orientação é escolhida AQUI e injetada no @page.
export default function LabelPrintControls() {
  const [landscape, setLandscape] = useState(true);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const t = setTimeout(() => window.print(), 500);
    return () => clearTimeout(t);
  }, []);

  // Paisagem: 100 x 70 mm (deitada). Retrato: 70 x 100 mm (em pé).
  const w = landscape ? "100mm" : "70mm";
  const h = landscape ? "70mm" : "100mm";

  const css = `
    .mf-label { width: ${w}; height: ${h}; }
    @media print {
      @page { size: ${w} ${h}; margin: 0; }
      .mf-label { width: ${w} !important; height: ${h} !important; }
    }
  `;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 px-4 py-2 text-sm font-medium"
      >
        🖨 Imprimir etiquetas
      </button>
      <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
        <button
          type="button"
          onClick={() => setLandscape(true)}
          className={`px-3 py-2 text-sm font-medium ${landscape ? "bg-slate-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
        >
          Paisagem (100×70)
        </button>
        <button
          type="button"
          onClick={() => setLandscape(false)}
          className={`px-3 py-2 text-sm font-medium border-l border-slate-300 ${!landscape ? "bg-slate-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
        >
          Retrato (70×100)
        </button>
      </div>
    </>
  );
}
