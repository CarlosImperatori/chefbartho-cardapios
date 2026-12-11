import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { dietEndDate, daysUntil } from "@/lib/diet";

// GET /clientes/export -> planilha CSV (separador ';', compatível com Excel pt-BR).
export async function GET() {
  await requireArea("clientes");

  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      menus: {
        where: { status: "APROVADO" },
        select: {
          deliveryDate: true,
          quantity: true,
          mealType: true,
          totalPrice: true,
          createdAt: true,
        },
      },
    },
  });

  const cell = (v: string | number) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const brl = (n: number) => n.toFixed(2).replace(".", ",");
  const dt = (d: Date | null | undefined) =>
    d ? new Date(d).toLocaleDateString("pt-BR") : "";

  const header = [
    "Nome",
    "Telefone",
    "Email",
    "Celíaco",
    "Sem lactose",
    "Restrições",
    "Primeira compra",
    "Pedidos aprovados",
    "Total gasto (R$)",
    "Última compra",
    "Fim estimado da dieta",
    "Dias restantes",
  ];

  const rows = clients.map((c) => {
    const approved = c.menus;
    const totalSpent = approved.reduce((s, m) => s + m.totalPrice, 0);
    const withDate = approved
      .filter((m) => m.deliveryDate)
      .sort(
        (a, b) =>
          new Date(b.deliveryDate!).getTime() -
          new Date(a.deliveryDate!).getTime(),
      );
    const last = withDate[0];
    const end = last
      ? dietEndDate(new Date(last.deliveryDate!), last.quantity, last.mealType)
      : null;
    const daysLeft = end ? daysUntil(end) : "";

    return [
      c.name,
      c.phone ?? "",
      c.email ?? "",
      c.celiac ? "Sim" : "Não",
      c.lactoseFree ? "Sim" : "Não",
      c.restrictions ?? "",
      c.firstPurchase ? "Sim" : "Não",
      approved.length,
      brl(totalSpent),
      dt(last?.deliveryDate ?? null),
      end ? dt(end) : "",
      daysLeft,
    ]
      .map(cell)
      .join(";");
  });

  // BOM para o Excel reconhecer UTF-8
  const csv = "﻿" + [header.map(cell).join(";"), ...rows].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes.csv"`,
    },
  });
}
