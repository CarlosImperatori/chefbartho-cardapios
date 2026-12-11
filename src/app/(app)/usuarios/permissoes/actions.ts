"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { AREA_KEYS, EDITABLE_ROLES } from "@/lib/constants";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

// Reescreve as permissões dos perfis editáveis (ADMIN sempre tem tudo).
export async function savePermissions(formData: FormData) {
  await requireArea("usuarios");

  const roles = [...EDITABLE_ROLES];
  await prisma.rolePermission.deleteMany({ where: { role: { in: roles } } });

  const data: { role: string; area: string }[] = [];
  for (const role of roles) {
    for (const area of AREA_KEYS) {
      if (formData.get(`perm:${role}:${area}`) != null) data.push({ role, area });
    }
  }
  if (data.length) await prisma.rolePermission.createMany({ data });

  revalidatePath("/", "layout");
  redirect("/usuarios/permissoes?ok=1");
}
