import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard, Card, Button, LinkButton } from "@/components/ui";
import { formatBRL } from "@/lib/pricing";
import { waMeLink } from "@/lib/contact";
import Link from "next/link";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string }>;
}) {
  const user = await requireArea("dashboard");
  const { inicio, fim } = await searchParams;

  const start = inicio ? new Date(inicio + "T00:00:00") : null;
  const end = fim ? new Date(fim + "T23:59:59") : null;
  const inPeriod = (ref: Date) =>
    (!start || ref >= start) && (!end || ref <= end);

  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      menus: {
        where: { status: "APROVADO" },
        select: {
          deliveryDate: true,
          createdAt: true,
          totalPrice: true,
          quantity: true,
        },
      },
    },
  });

  let faturamento = 0;
  let pedidos = 0;
  let refeicoes = 0;
  let maior = { name: "—", value: 0 };

  const rows = clients.map((c) => {
    const inRange = c.menus.filter((m) =>
      inPeriod(m.deliveryDate ?? m.createdAt),
    );
    const totalSpent = inRange.reduce((s, m) => s + m.totalPrice, 0);
    const meals = inRange.reduce((s, m) => s + m.quantity, 0);

    faturamento += totalSpent;
    pedidos += inRange.length;
    refeicoes += meals;
    if (totalSpent > maior.value) maior = { name: c.name, value: totalSpent };

    const withDate = inRange
      .filter((m) => m.deliveryDate)
      .sort(
        (a, b) =>
          new Date(b.deliveryDate!).getTime() -
          new Date(a.deliveryDate!).getTime(),
      );
    return {
      id: c.id,
      name: c.name,
      phone: c.phone ?? "",
      orders: inRange.length,
      meals,
      totalSpent,
      lastPurchase: withDate[0]?.deliveryDate ?? inRange[0]?.createdAt ?? null,
    };
  });

  const ticketMedio = pedidos ? faturamento / pedidos : 0;
  // Tabela ordenada por maior gasto no período (maior cliente no topo).
  const tableRows = [...rows].sort((a, b) => b.totalSpent - a.totalSpent);
  const periodo =
    start && end
      ? `${start.toLocaleDateString("pt-BR")} a ${end.toLocaleDateString("pt-BR")}`
      : "todo o período";

  const fmtDate = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("pt-BR") : "—";

  return (
    <div>
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        description="Painel — indicadores por período."
        action={
          <LinkButton href="/clientes/export" variant="secondary">
            ⬇ Exportar planilha
          </LinkButton>
        }
      />

      {/* Filtro de período */}
      <Card className="p-5 mb-6">
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">De</label>
            <input
              type="date"
              name="inicio"
              defaultValue={inicio}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Até</label>
            <input
              type="date"
              name="fim"
              defaultValue={fim}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit">Filtrar</Button>
          {(inicio || fim) && (
            <Link href="/" className="text-sm text-slate-500 self-center hover:underline">
              Limpar
            </Link>
          )}
          <span className="text-sm text-slate-500 self-center">
            Período: {periodo}
          </span>
        </form>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Faturamento" value={formatBRL(faturamento)} />
        <StatCard label="Ticket médio" value={formatBRL(ticketMedio)} />
        <StatCard label="Refeições produzidas" value={refeicoes} />
        <StatCard
          label="Maior cliente"
          value={
            <span className="block leading-tight">
              {maior.name}
              <span className="block text-sm font-normal text-slate-500">
                {formatBRL(maior.value)}
              </span>
            </span>
          }
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label="Pedidos no período" value={pedidos} />
        <StatCard label="Clientes cadastrados" value={clients.length} href="/clientes" />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Clientes (por gasto no período)</h2>
          <Link href="/clientes" className="text-sm text-emerald-600">
            Gerenciar
          </Link>
        </div>
        {tableRows.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhum cliente cadastrado.{" "}
            <Link href="/clientes" className="text-emerald-600">Cadastrar</Link>.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 font-medium">Cliente</th>
                  <th className="py-2 font-medium">Telefone</th>
                  <th className="py-2 font-medium">Última compra</th>
                  <th className="py-2 font-medium text-center">Pedidos</th>
                  <th className="py-2 font-medium text-center">Refeições</th>
                  <th className="py-2 font-medium text-right">Gasto</th>
                  <th className="py-2 font-medium text-right">WhatsApp</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => {
                  const wa = waMeLink(
                    r.phone,
                    `Olá ${r.name.split(" ")[0]}! Aqui é da Chef Barthô. 😊`,
                  );
                  return (
                    <tr key={r.id} className="border-b border-slate-50">
                      <td className="py-2">
                        <Link href={`/clientes/${r.id}`} className="text-emerald-700 hover:underline">
                          {r.name}
                        </Link>
                      </td>
                      <td className="py-2">{r.phone || "—"}</td>
                      <td className="py-2">{fmtDate(r.lastPurchase)}</td>
                      <td className="py-2 text-center">{r.orders}</td>
                      <td className="py-2 text-center">{r.meals}</td>
                      <td className="py-2 text-right">{formatBRL(r.totalSpent)}</td>
                      <td className="py-2 text-right">
                        {wa ? (
                          <a href={wa} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline font-medium">
                            Enviar
                          </a>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
