import { requireArea } from "@/lib/permissions";
import { menuStatusLabel } from "@/lib/constants";
import { parseMealLabels, menuMealTypeLabel } from "@/lib/menu";
import { loadReport, approvalDate, lastDeliveryMap } from "../_query";

// GET /relatorios/export?inicio=&fim=&q=&nutri=&status= -> CSV (';', Excel pt-BR).
export async function GET(request: Request) {
  await requireArea("relatorios");
  const { searchParams } = new URL(request.url);
  const menus = await loadReport({
    inicio: searchParams.get("inicio") ?? undefined,
    fim: searchParams.get("fim") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    nutri: searchParams.get("nutri") ?? undefined,
    status: searchParams.get("status") ?? undefined,
  });
  const ultimaEntrega = await lastDeliveryMap(menus.map((m) => m.clientId));

  const cell = (v: string | number) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const brl = (n: number) => n.toFixed(2).replace(".", ",");
  const dt = (d: Date | null | undefined) => (d ? new Date(d).toLocaleDateString("pt-BR") : "");

  const header = [
    "Cliente",
    "Telefone",
    "Nutricionista",
    "Refeição",
    "Qtd",
    "Valor (R$)",
    "Situação",
    "Aprovado",
    "Entrega",
    "Última entrega",
    "Aprovado em",
    "Elaborado em",
  ];

  const rows = menus.map((m) =>
    [
      m.clientNameOverride.trim() || m.client.name,
      m.client.phone ?? "",
      m.nutritionist?.name ?? "",
      menuMealTypeLabel(m.mealType, parseMealLabels(m.mealLabels)),
      m.quantity,
      brl(m.totalPrice),
      menuStatusLabel(m.status),
      m.status === "APROVADO" ? "Sim" : "Não",
      dt(m.deliveryDate),
      dt(ultimaEntrega.get(m.clientId) ?? null),
      dt(approvalDate(m)),
      dt(m.createdAt),
    ]
      .map(cell)
      .join(";"),
  );

  // BOM para o Excel reconhecer UTF-8.
  const csv = "﻿" + [header.map(cell).join(";"), ...rows].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-cardapios.csv"`,
    },
  });
}
