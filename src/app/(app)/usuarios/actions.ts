"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { hashPassword } from "@/lib/password";
import { ROLES } from "@/lib/constants";
import { revalidatePath } from "next/cache";

const ROLE_VALUES = ROLES.map((r) => r.value) as string[];

export interface FormState {
  error?: string;
  ok?: boolean;
}

// Edita nome e perfil de um usuário existente.
export async function updateUser(formData: FormData) {
  const admin = await requireArea("usuarios");
  const id = String(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  let role = String(formData.get("role") ?? "");
  if (!name || !ROLE_VALUES.includes(role)) return;

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return;

  // Não permite rebaixar a si mesmo (evita auto-bloqueio).
  if (id === admin.id) role = target.role;

  // Não permite remover o último administrador ativo.
  if (target.role === "ADMIN" && role !== "ADMIN") {
    const admins = await prisma.user.count({
      where: { role: "ADMIN", active: true },
    });
    if (admins <= 1) role = "ADMIN";
  }

  await prisma.user.update({ where: { id }, data: { name, role } });
  revalidatePath("/usuarios");
  revalidatePath("/", "layout"); // atualiza menu/acesso
}

export async function createUser(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireArea("usuarios");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "ATENDENTE");

  if (!name || !email || !password) {
    return { error: "Preencha nome, e-mail e senha." };
  }
  if (password.length < 6) {
    return { error: "A senha deve ter ao menos 6 caracteres." };
  }
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { error: "Já existe um usuário com este e-mail." };

  await prisma.user.create({
    data: { name, email, passwordHash: await hashPassword(password), role },
  });
  revalidatePath("/usuarios");
  return { ok: true };
}

export async function toggleUserActive(formData: FormData) {
  const admin = await requireArea("usuarios");
  const id = String(formData.get("id"));
  if (id === admin.id) return; // não desativa a si mesmo
  const user = await prisma.user.findUnique({ where: { id } });
  if (user) {
    await prisma.user.update({
      where: { id },
      data: { active: !user.active },
    });
    revalidatePath("/usuarios");
  }
}

export async function resetPassword(formData: FormData) {
  await requireArea("usuarios");
  const id = String(formData.get("id"));
  const password = String(formData.get("password") ?? "");
  if (password.length < 6) return;
  await prisma.user.update({
    where: { id },
    data: { passwordHash: await hashPassword(password) },
  });
  revalidatePath("/usuarios");
}
