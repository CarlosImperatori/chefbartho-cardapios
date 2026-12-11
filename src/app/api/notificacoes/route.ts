import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Respostas do cliente ainda não vistas (aprovou / reprovou / pediu alteração).
// Usado pelo aviso desktop para notificar novas mensagens.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ items: [] }, { status: 401 });

  const menus = await prisma.menu.findMany({
    where: { clientActionSeen: false, clientAction: { not: null } },
    include: { client: { select: { name: true } } },
    orderBy: { clientActionAt: "desc" },
    take: 30,
  });

  const items = menus.map((m) => ({
    id: m.id,
    client: m.client.name,
    action: m.clientAction,
    at: m.clientActionAt ? m.clientActionAt.getTime() : 0,
  }));

  return NextResponse.json({ items });
}
