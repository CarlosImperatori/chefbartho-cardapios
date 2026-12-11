"use client";

// Abre a caixa de impressão do navegador (salvar como PDF). O CSS de impressão
// esconde os filtros/botões e mostra só a relação.
export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
    >
      🖨 PDF (imprimir)
    </button>
  );
}
