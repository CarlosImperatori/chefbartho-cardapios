import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { macroGroupLabel, unitInfo } from "@/lib/constants";
import { pricePerUnit } from "@/lib/pricing";

// GET /ingredientes/export -> planilha CSV (separador ';', compatível com Excel pt-BR).
export async function GET() {
  await requireArea("ingredientes");

  const ingredients = await prisma.ingredient.findMany({
    orderBy: [{ group: "asc" }, { name: "asc" }],
  });

  const cell = (v: string | number) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n: number, digits = 2) =>
    n.toLocaleString("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  const header = [
    "Grupo",
    "Ingrediente",
    "Unidade",
    "Valor (R$)",
    "Peso bruto",
    "Peso líquido",
    "Valor por unidade (R$)",
    "Glúten",
    "Lactose",
    "Ativo",
  ];

  const rows = ingredients.map((i) => {
    const info = unitInfo(i.unit);
    const perUnit = pricePerUnit(i.price, i.netMeasure);
    return [
      macroGroupLabel(i.group),
      i.name,
      i.unit,
      num(i.price),
      num(i.grossMeasure),
      num(i.netMeasure),
      `${num(perUnit, 4)}/${info.measure}`,
      i.containsGluten ? "Sim" : "Não",
      i.containsLactose ? "Sim" : "Não",
      i.active ? "Sim" : "Não",
    ]
      .map(cell)
      .join(";");
  });

  // BOM para o Excel reconhecer UTF-8
  const csv = "﻿" + [header.map(cell).join(";"), ...rows].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ingredientes.csv"`,
    },
  });
}
