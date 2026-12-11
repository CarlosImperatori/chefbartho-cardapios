"use client";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="bg-orange text-white hover:bg-orange-2 px-4 py-2 text-sm font-display lowercase tracking-tight print:hidden transition-colors"
    >
      🖨 Imprimir / Salvar PDF
    </button>
  );
}
