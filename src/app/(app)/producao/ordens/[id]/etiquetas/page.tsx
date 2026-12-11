import { requireArea } from "@/lib/permissions";
import { buildLabels } from "@/lib/labels";
import { PageHeader, Card } from "@/components/ui";
import { weekDayLabel, mealTypeLabel } from "@/lib/constants";
import { formatGrams, productionBatch } from "@/lib/zpl";
import { notFound } from "next/navigation";
import Link from "next/link";
import CopyZpl from "./CopyZpl";
import LabelPrintControls from "./LabelPrintControls";

// CSS de impressão: cada etiqueta vira uma página de 100×70 mm (sem margem),
// texto em preto, sem bordas/sombra. O resto da tela não é impresso.
const PRINT_CSS = `
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  .mf-print-hide { display: none !important; }
  .mf-labels { display: block !important; gap: 0 !important; }
  .mf-label {
    box-sizing: border-box !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    margin: 0 !important;
    padding: 4mm !important;
    overflow: hidden !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  /* Quebra ANTES de cada etiqueta seguinte (evita a página em branco no fim). */
  .mf-label + .mf-label {
    break-before: page !important;
    page-break-before: always !important;
  }
  .mf-label, .mf-label * { color: #000 !important; }
  .mf-divider { background: #000 !important; }
  .mf-divider-t { border-top-color: #000 !important; }
}
`;

export default async function EtiquetasPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string }>;
}) {
  await requireArea("producao_ordens");
  const { id } = await params;
  const { tipo } = await searchParams;
  const kind = tipo === "manual" ? "order" : "menu";
  const query = kind === "order" ? "?tipo=manual" : "";

  const built = await buildLabels(kind, id);
  if (!built) notFound();

  const { clientName, labels, zpl, epl } = built;

  return (
    <div>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      <div className="mf-print-hide">
      <PageHeader
        title={`Etiquetas — ${clientName}`}
        description={`${labels.length} etiqueta(s) · 100x70mm · uma por marmita`}
        action={
          <Link
            href="/producao/ordens"
            className="text-sm text-slate-600 hover:underline self-center"
          >
            ← Voltar
          </Link>
        }
      />

      <Card className="p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <LabelPrintControls />
          <a
            href={`/producao/ordens/${id}/labels${query ? query + "&" : "?"}fmt=epl`}
            className="rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-4 py-2 text-sm font-medium"
          >
            ⬇ .epl (ZT230)
          </a>
          <CopyZpl text={epl} label="Copiar EPL" />
          <a
            href={`/producao/ordens/${id}/labels${query ? query + "&" : "?"}fmt=zpl`}
            className="text-sm text-slate-500 hover:underline self-center"
          >
            baixar .zpl
          </a>
          <CopyZpl text={zpl} label="Copiar ZPL" />
        </div>
        <p className="text-sm text-slate-500 mt-3">
          <strong>Imprimir etiquetas</strong> envia direto para a impressora (escolha
          a Zebra e o tamanho 100×70 mm) — não precisa do Zebra Setup Utilities. Se
          preferir enviar o comando puro, use o <strong>.epl</strong> (a ZT230 sai de
          fábrica em EPL) ou o <strong>.zpl</strong>.
        </p>
        <details className="mt-3">
          <summary className="text-sm text-slate-600 cursor-pointer select-none">
            Ver conteúdo EPL (texto — não é vídeo)
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 text-slate-100 text-[11px] leading-tight p-3 whitespace-pre-wrap">
{epl}
          </pre>
        </details>
      </Card>
      </div>

      <div className="mf-labels flex flex-wrap gap-4">
        {labels.map((l, i) => (
          <div
            key={i}
            className="mf-label border-2 border-slate-300 rounded-md bg-white p-4 flex flex-col"
          >
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              Nome do cliente
            </p>
            <p className="text-lg font-bold leading-tight">{l.client}</p>
            <div className="mf-divider h-px bg-slate-300 my-2" />
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              Composição do dia
            </p>
            <ul className="text-sm leading-snug flex-1 mt-0.5 space-y-0.5">
              {l.composition.map((c, j) => (
                <li key={j}>
                  <span className="font-semibold">{c.recipe}</span>
                  {formatGrams(c.grams) && (
                    <span className="text-slate-600">
                      {" "}
                      {formatGrams(c.grams)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {(() => {
              const b = productionBatch(l.producedAt);
              return (
                <div className="mf-divider-t mt-1 border-t border-slate-200 pt-1 flex items-end justify-between">
                  <div className="text-[10px] leading-tight text-slate-600">
                    <p>Fab: {b.fabLabel} · Val: {b.validadeLabel} ({b.dias} dias)</p>
                    <p>Lote: {b.lote}</p>
                  </div>
                  <p className="text-base font-bold leading-tight text-right">
                    {weekDayLabel(l.dayOfWeek)}{" "}
                    <span className="text-[10px] font-normal text-slate-500">
                      {l.mealLabel?.trim() || mealTypeLabel(l.mealType)}
                    </span>
                  </p>
                </div>
              );
            })()}
          </div>
        ))}
      </div>
    </div>
  );
}
