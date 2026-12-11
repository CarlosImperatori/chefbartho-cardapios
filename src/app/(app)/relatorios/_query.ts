import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export interface ReportFilters {
  inicio?: string;
  fim?: string;
  q?: string;
  nutri?: string; // id do nutricionista, "none" (sem nutricionista) ou "" (todos)
  status?: string; // "APROVADO" | "nao" (não aprovado) | "" (todos)
}

// Monta o filtro Prisma a partir dos parâmetros da tela/URL.
export function buildWhere(f: ReportFilters): Prisma.MenuWhereInput {
  const where: Prisma.MenuWhereInput = {};

  if (f.inicio || f.fim) {
    const d: Prisma.DateTimeNullableFilter = {};
    if (f.inicio) d.gte = new Date(f.inicio + "T00:00:00");
    if (f.fim) d.lte = new Date(f.fim + "T23:59:59");
    where.deliveryDate = d;
  }
  const q = (f.q ?? "").trim();
  if (q) where.client = { name: { contains: q } };

  if (f.nutri === "none") where.nutritionistId = null;
  else if (f.nutri) where.nutritionistId = f.nutri;

  if (f.status === "APROVADO") where.status = "APROVADO";
  else if (f.status === "nao") where.status = { not: "APROVADO" };

  return where;
}

export type ReportMenu = Awaited<ReturnType<typeof loadReport>>[number];

export async function loadReport(f: ReportFilters) {
  return prisma.menu.findMany({
    where: buildWhere(f),
    include: { client: true, nutritionist: true },
    orderBy: [{ deliveryDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
  });
}

// Data de aprovação: se o cliente aprovou pelo link usa clientActionAt; senão a
// aprovação manual (approvedAt). Null quando não aprovado.
export function approvalDate(m: {
  status: string;
  clientAction: string | null;
  clientActionAt: Date | null;
  approvedAt: Date | null;
}): Date | null {
  if (m.status !== "APROVADO") return null;
  if (m.clientAction === "APROVOU" && m.clientActionAt) return m.clientActionAt;
  return m.approvedAt ?? null;
}
