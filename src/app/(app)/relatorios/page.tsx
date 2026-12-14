import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, Button } from "@/components/ui";
import { menuStatusLabel } from "@/lib/constants";
import { parseMealLabels, menuMealTypeLabel } from "@/lib/menu";
import { formatBRL } from "@/lib/pricing";
import { loadReport, approvalDate, lastDeliveryMap } from "./_query";

const statusColor: Record<string, "slate" | "green" | "amber" | "red" | "blue" | "sky"> = {
  RASCUNHO: "slate",
  ENVIADO: "blue",
  VISUALIZADO: "amber",
  APROVADO: "sky",
  REPROVADO: "red",
};

const fmtDate = (d: Date | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string; q?: string; nutri?: string; status?: string }>;
}) {
  await requireArea("relatorios");
  const { inicio, fim, q, nutri, status } = await searchParams;

  const [menus, nutritionists] = await Promise.all([
    loadReport({ inicio, fim, q, nutri, status }),
    prisma.nutritionist.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const aprovados = menus.filter((m) => m.status === "APROVADO");
  const totalAprovado = aprovados.reduce((s, m) => s + m.totalPrice, 0);

  // Última entrega por cliente (data mais recente entre os cardápios aprovados).
  const ultimaEntrega = await lastDeliveryMap(menus.map((m) => m.clientId));

  const exportQuery = new URLSearchParams();
  for (const [k, v] of Object.entries({ inicio, fim, q, nutri, status })) {
    if (v) exportQuery.set(k, v);
  }

  const inputCls = "rounded-lg border border-slate-300 px-3 py-2 text-sm";

  return (
    <div>
      <PageHeader
        title="Relatórios"
        description="Cardápios por período, nutricionista e situação (aprovado ou não)."
      />

      {/* Filtros */}
      <Card className="p-4 mb-4">
        <form className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium mb-1">Buscar cliente</label>
            <input type="search" name="q" defaultValue={q} placeholder="Nome do cliente…" className={`w-full ${inputCls}`} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nutricionista</label>
            <select name="nutri" defaultValue={nutri ?? ""} className={`bg-white ${inputCls}`}>
              <option value="">Todos</option>
              <option value="none">Sem nutricionista</option>
              {nutritionists.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Situação</label>
            <select name="status" defaultValue={status ?? ""} className={`bg-white ${inputCls}`}>
              <option value="">Todas</option>
              <option value="APROVADO">Aprovados</option>
              <option value="nao">Não aprovados</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Entrega de</label>
            <input type="date" name="inicio" defaultValue={inicio} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">até</label>
            <input type="date" name="fim" defaultValue={fim} className={inputCls} />
          </div>
          <Button type="submit">Filtrar</Button>
        </form>
      </Card>

      {/* Resumo + export */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-600 flex flex-wrap gap-2">
          <Badge color="slate">{menus.length} cardápio(s)</Badge>
          <Badge color="green">{aprovados.length} aprovado(s)</Badge>
          <span className="self-center">Total aprovado: <strong>{formatBRL(totalAprovado)}</strong></span>
        </div>
        <a
          href={`/relatorios/export${exportQuery.toString() ? `?${exportQuery.toString()}` : ""}`}
          className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-2 text-sm font-medium"
        >
          ⬇ Exportar planilha (Excel)
        </a>
      </div>

      {menus.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">
          Nenhum cardápio para os filtros selecionados.
        </Card>
      ) : (
        <Card className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1120px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 font-medium">Cliente</th>
                  <th className="py-2 font-medium">Telefone</th>
                  <th className="py-2 font-medium">Nutricionista</th>
                  <th className="py-2 font-medium">Refeição</th>
                  <th className="py-2 font-medium text-right">Qtd</th>
                  <th className="py-2 font-medium text-right">Valor</th>
                  <th className="py-2 font-medium">Situação</th>
                  <th className="py-2 font-medium">Entrega</th>
                  <th className="py-2 font-medium">Última entrega</th>
                  <th className="py-2 font-medium">Aprovado em</th>
                </tr>
              </thead>
              <tbody>
                {menus.map((m) => {
                  const aprovadoEm = approvalDate(m);
                  return (
                    <tr key={m.id} className="border-b border-slate-50">
                      <td className="py-2 font-medium">{m.clientNameOverride.trim() || m.client.name}</td>
                      <td className="py-2 whitespace-nowrap">{m.client.phone || <span className="text-slate-300">—</span>}</td>
                      <td className="py-2">{m.nutritionist?.name ?? <span className="text-slate-300">—</span>}</td>
                      <td className="py-2">{menuMealTypeLabel(m.mealType, parseMealLabels(m.mealLabels))}</td>
                      <td className="py-2 text-right">{m.quantity}</td>
                      <td className="py-2 text-right">{formatBRL(m.totalPrice)}</td>
                      <td className="py-2">
                        <Badge color={statusColor[m.status] ?? "slate"}>{menuStatusLabel(m.status)}</Badge>
                      </td>
                      <td className="py-2 whitespace-nowrap">{fmtDate(m.deliveryDate)}</td>
                      <td className="py-2 whitespace-nowrap">{fmtDate(ultimaEntrega.get(m.clientId) ?? null)}</td>
                      <td className="py-2 whitespace-nowrap">{fmtDate(aprovadoEm)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
