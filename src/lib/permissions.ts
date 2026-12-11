import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser, type SessionUser } from "@/lib/auth";
import { AREAS, AREA_KEYS } from "@/lib/constants";

// Áreas que o perfil pode acessar. ADMIN tem tudo.
export async function getAllowedAreas(role: string): Promise<Set<string>> {
  if (role === "ADMIN") return new Set(AREA_KEYS);
  const rows = await prisma.rolePermission.findMany({ where: { role } });
  return new Set(rows.map((r) => r.area));
}

// Primeira área (na ordem de AREAS) que o perfil pode acessar — usado para
// levar o usuário a uma página válida quando ele não pode ver onde tentou ir.
export function firstAllowedHref(allowed: Set<string>): string {
  for (const a of AREAS) if (allowed.has(a.key)) return a.href;
  return "/sem-acesso";
}

// Garante login + acesso à área; senão redireciona para uma área permitida.
export async function requireArea(area: string): Promise<SessionUser> {
  const user = await requireUser();
  const allowed = await getAllowedAreas(user.role);
  if (!allowed.has(area)) redirect(firstAllowedHref(allowed));
  return user;
}
