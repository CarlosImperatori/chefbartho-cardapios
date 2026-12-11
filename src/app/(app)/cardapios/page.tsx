import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, LinkButton, Button } from "@/components/ui";
import { menuStatusLabel } from "@/lib/constants";
import { parseMealLabels, menuMealTypeLabel } from "@/lib/menu";
import { formatBRL } from "@/lib/pricing";
import Link from "next/link";
import DeleteMenuButton from "./[id]/DeleteMenuButton";
import RowClientName from "./RowClientName";
import { repeatMenu, setStatus } from "./actions";
import type { Prisma } from "@/generated/prisma/client";

const statusColor: Record<string, "slate" | "green" | "amber" | "red" | "blue" | "sky"> = {
  RASCUNHO: "slate",
  ENVIADO: "blue",
  VISUALIZADO: "amber",
  APROVADO: "sky",
  REPROVADO: "red",
};

const fmtDT: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

function actionLabel(a: string | null): string {
  if (a === "APROVOU") return "aprovou o cardápio";
  if (a === "REPROVOU") return "recusou o cardápio";
  if (a === "ALTERACAO") return "pediu alteração";
  return "atualizou";
}

export default async function CardapiosPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string; q?: string }>;
}) {
  const user = await requireArea("cardapios");
  const isAdmin = user.role === "ADMIN";
  const { inicio, fim, q } = await searchParams;
  const busca = (q ?? "").trim();

  // Filtros: data de entrega e/ou nome do cliente (opcionais).
  const where: Prisma.MenuWhereInput = {};
  if (inicio || fim) {
    const deliveryFilter: Prisma.DateTimeNullableFilter = {};
    if (inicio) deliveryFilter.gte = new Date(inicio + "T00:00:00");
    if (fim) deliveryFilter.lte = new Date(fim + "T23:59:59");
    where.deliveryDate = deliveryFilter;
  }
  if (busca) {
    where.client = { name: { contains: busca } };
  }

  const menus = await prisma.menu.findMany({
    where,
    // Sempre por data de entrega (mais recente primeiro); sem data vai para o fim.
    orderBy: [
      { deliveryDate: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
    ],
    include: { client: true },
  });

  const alerts = menus.filter((m) => !m.clientActionSeen && m.clientAction);

  return (
    <div>
      <PageHeader
        title="Cardápios"
        description="Cardápios gerados para os clientes."
        action={<LinkButton href="/cardapios/novo">+ Novo cardápio</LinkButton>}
      />

      {alerts.length > 0 && (
        <div className="mb-4 rounded-lg bg-amber-50 border border-amber-300 px-4 py-3">
          <p className="font-semibold text-amber-800 text-sm mb-1">
            🔔 {alerts.length} atualização(ões) de cliente
          </p>
          <ul className="text-sm text-amber-900 space-y-0.5">
            {alerts.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/cardapios/${m.id}`}
                  className="font-medium hover:underline"
                >
                  {m.client.name}
                </Link>{" "}
                {actionLabel(m.clientAction)}
                {m.clientNote ? `: “${m.clientNote}”` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Filtro por cliente e data de entrega */}
      <Card className="p-4 mb-4">
        <form className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium mb-1">Buscar cliente</label>
            <input
              type="search"
              name="q"
              defaultValue={busca}
              placeholder="Nome do cliente…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Entrega de</label>
            <input type="date" name="inicio" defaultValue={inicio} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">até</label>
            <input type="date" name="fim" defaultValue={fim} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <Button type="submit">Filtrar</Button>
          {(inicio || fim || busca) && (
            <Link href="/cardapios" className="text-sm text-slate-500 hover:underline self-center">
              Limpar
            </Link>
          )}
        </form>
      </Card>

      {menus.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">
          {busca ? (
            <>Nenhum cardápio para “{busca}”.</>
          ) : inicio || fim ? (
            "Nenhum cardápio com entrega neste período."
          ) : (
            <>
              Nenhum cardápio.{" "}
              <Link href="/cardapios/novo" className="text-emerald-600">Criar o primeiro</Link>.
            </>
          )}
        </Card>
      ) : (
        <Card className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 font-medium">Cliente</th>
                  <th className="py-2 font-medium">Elaborado em</th>
                  <th className="py-2 font-medium">Refeição</th>
                  <th className="py-2 font-medium">Qtd</th>
                  <th className="py-2 font-medium">Entrega</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium">Aprovação</th>
                  <th className="py-2 font-medium text-right">Valor</th>
                  <th className="py-2 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {menus.map((m) => (
                  <tr key={m.id} className="border-b border-slate-50">
                    <td className="py-2 font-medium">
                      <RowClientName
                        menuId={m.id}
                        href={`/cardapios/${m.id}`}
                        displayName={m.clientNameOverride.trim() || m.client.name}
                        disabled={m.status === "APROVADO" && !m.editUnlocked}
                      />
                      {!m.clientActionSeen && m.clientAction && (
                        <span title="Atualização do cliente" className="ml-1">🔔</span>
                      )}
                    </td>
                    <td className="py-2 text-slate-600 whitespace-nowrap">
                      {m.createdAt.toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-2">{menuMealTypeLabel(m.mealType, parseMealLabels(m.mealLabels))}</td>
                    <td className="py-2">{m.quantity}</td>
                    <td className="py-2">
                      {m.deliveryDate ? m.deliveryDate.toLocaleDateString("pt-BR") : "—"}
                    </td>
                    <td className="py-2">
                      <Badge color={statusColor[m.status] ?? "slate"}>{menuStatusLabel(m.status)}</Badge>
                    </td>
                    <td className="py-2 text-slate-600 whitespace-nowrap">
                      {m.clientAction === "APROVOU" && m.clientActionAt ? (
                        <>
                          <span className="text-slate-400">Cliente</span>
                          <br />
                          {m.clientActionAt.toLocaleString("pt-BR", fmtDT)}
                        </>
                      ) : m.approvedByName && m.approvedAt ? (
                        <>
                          <span className="text-slate-400">{m.approvedByName}</span>
                          <br />
                          {m.approvedAt.toLocaleString("pt-BR", fmtDT)}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2 text-right font-medium">{formatBRL(m.totalPrice)}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <form action={repeatMenu} className="inline">
                        <input type="hidden" name="menuId" value={m.id} />
                        <button
                          type="submit"
                          title="Criar um novo cardápio com este conteúdo"
                          className="text-emerald-700 hover:underline mr-3"
                        >
                          🔁 Repetir
                        </button>
                      </form>
                      {m.status !== "APROVADO" && m.status !== "REPROVADO" && (
                        <form action={setStatus} className="inline">
                          <input type="hidden" name="menuId" value={m.id} />
                          <input type="hidden" name="status" value="REPROVADO" />
                          <button
                            type="submit"
                            title="Marcar o cardápio como reprovado"
                            className="text-red-600 hover:underline mr-3"
                          >
                            ✕ Reprovar
                          </button>
                        </form>
                      )}
                      {isAdmin && (
                        <DeleteMenuButton menuId={m.id} clientName={m.client.name} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
