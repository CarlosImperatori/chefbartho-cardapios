import { requireArea } from "@/lib/permissions";
import { MACRO_GROUPS, macroGroupLabel } from "@/lib/constants";
import { loadInsumos } from "../_insumos";

// GET /producao/export?inicio=&fim=  -> planilha CSV (';', compatível com Excel pt-BR).
export async function GET(request: Request) {
  await requireArea("producao_insumos");

  const { searchParams } = new URL(request.url);
  const inicio = searchParams.get("inicio") ?? "";
  const fim = searchParams.get("fim") ?? "";
  const start = inicio ? new Date(inicio + "T00:00:00") : null;
  const end = fim ? new Date(fim + "T23:59:59") : null;
  // Se vierem ids, exporta só as dietas selecionadas; senão, todas do período.
  const ids = searchParams.getAll("ids");
  const menuIds = ids.length > 0 ? ids : undefined;

  const cell = (v: string | number) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n: number) =>
    (Number.isInteger(n) ? n : Math.round(n * 10) / 10).toString().replace(".", ",");

  const header = ["Grupo", "Subproduto a produzir", "Produto base", "Refeições", "Total a produzir (g)"];
  const lines: string[] = [header.map(cell).join(";")];

  if (start && end) {
    const { aggs } = await loadInsumos(start, end, menuIds);
    // Ordena por grupo (ordem dos macro) e, dentro do grupo, por gramas (desc).
    const groupOrder = new Map<string, number>(
      MACRO_GROUPS.map((g, i) => [g.value, i] as [string, number]),
    );
    const sorted = [...aggs].sort(
      (a, b) =>
        (groupOrder.get(a.group) ?? 99) - (groupOrder.get(b.group) ?? 99) ||
        b.grams - a.grams,
    );
    for (const a of sorted) {
      lines.push(
        [
          macroGroupLabel(a.group),
          a.name,
          a.product && a.product !== a.name ? a.product : "",
          num(a.portions),
          Math.round(a.grams),
        ]
          .map(cell)
          .join(";"),
      );
    }
  }

  // BOM para o Excel reconhecer UTF-8.
  const csv = "﻿" + lines.join("\r\n");
  const nome = `relacao-producao_${inicio || "periodo"}_${fim || ""}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
    },
  });
}
