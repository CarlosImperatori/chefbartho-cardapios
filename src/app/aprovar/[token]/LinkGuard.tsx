"use client";

import { useEffect, useState } from "react";

// Proteções do link de aprovação:
//  - Marca d'água com o nome do cliente (rastreável, desencoraja compartilhar).
//  - Dificulta impressão/print (bloqueia menu de contexto, Ctrl+P/S, @media print,
//    tenta limpar a área de transferência no Print Screen). NÃO é 100% à prova de
//    screenshot — isso é uma limitação do navegador/sistema operacional.
export default function LinkGuard({ watermark }: { watermark: string }) {
  const [flash, setFlash] = useState(false);

  // Dificulta print/cópia (melhor esforço).
  useEffect(() => {
    const blockContext = (e: MouseEvent) => e.preventDefault();
    const blockKeys = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      // Ctrl/Cmd + P (imprimir) ou S (salvar página)
      if ((e.ctrlKey || e.metaKey) && (k === "p" || k === "s")) {
        e.preventDefault();
      }
    };
    const onPrintScreen = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen") {
        // Tenta esvaziar a área de transferência e pisca a tela (desencoraja).
        navigator.clipboard?.writeText("").catch(() => {});
        setFlash(true);
        setTimeout(() => setFlash(false), 600);
      }
    };
    document.addEventListener("contextmenu", blockContext);
    document.addEventListener("keydown", blockKeys);
    document.addEventListener("keyup", onPrintScreen);
    return () => {
      document.removeEventListener("contextmenu", blockContext);
      document.removeEventListener("keydown", blockKeys);
      document.removeEventListener("keyup", onPrintScreen);
    };
  }, []);

  // Marca d'água (SVG repetido) com o nome do cliente.
  const wmText = `${watermark} · confidencial`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='160'><text x='10' y='90' fill='rgba(15,23,42,0.07)' font-size='15' font-family='sans-serif' transform='rotate(-22 150 80)'>${wmText.replace(/[<>&]/g, " ")}</text></svg>`;
  const wmBg = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

  return (
    <>
      {/* Bloqueio de impressão e seleção */}
      <style>{`
        @media print { body { display: none !important; } }
        body {
          -webkit-user-select: none; -moz-user-select: none; user-select: none;
          -webkit-touch-callout: none;
        }
        body input, body textarea { -webkit-user-select: text; user-select: text; }
      `}</style>

      {/* Marca d'água por cima de tudo (não bloqueia cliques) */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          backgroundImage: wmBg,
          backgroundRepeat: "repeat",
          pointerEvents: "none",
          zIndex: 40,
        }}
      />

      {/* Piscada ao tentar Print Screen */}
      {flash && (
        <div
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            background: "#0f172a",
            pointerEvents: "none",
            zIndex: 60,
          }}
        />
      )}
    </>
  );
}
