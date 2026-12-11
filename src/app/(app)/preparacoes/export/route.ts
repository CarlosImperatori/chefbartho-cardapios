import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { macroGroupLabel } from "@/lib/constants";
import { preparationCost } from "@/lib/pricing";

// GET /preparacoes/export -> planilha CSV (separador ';', compatível com Excel pt-BR).
export async function GET() {
  await requireArea("preparacoes");

  const preparations = await prisma.preparation.findMany({
    orderBy: [{ product: "asc" }, { name: "asc" }],
    include: { ingredients: { include: { ingredient: true } } },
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
    "Produto",
    "Subproduto",
    "Grupo",
    "Glúten",
    "Lactose",
    "Custo insumos (R$)",
    "Ativo",
    "Ingredientes (gramatura por refeição)",
  ];

  const rows = preparations.map((p) => {
    const cost = preparationCost(
      p.ingredients.map((pi) => ({
        amount: pi.grams,
        unit: pi.ingredient.unit,
        price: pi.ingredient.price,
        netMeasure: pi.ingredient.netMeasure,
      })),
    );
    const ings = p.ingredients
      .map((pi) => `${pi.ingredient.name} (${num(pi.grams, 0)}g)`)
      .join(", ");
    return [
      p.product,
      p.name,
      macroGroupLabel(p.group),
      p.containsGluten ? "Sim" : "Não",
      p.containsLactose ? "Sim" : "Não",
      num(cost),
      p.active ? "Sim" : "Não",
      ings,
    ]
      .map(cell)
      .join(";");
  });

  // BOM para o Excel reconhecer UTF-8
  const csv = "﻿" + [header.map(cell).join(";"), ...rows].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="preparacoes.csv"`,
    },
  });
}
