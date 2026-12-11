import { requireArea } from "@/lib/permissions";
import { PageHeader, Card, Button, Badge } from "@/components/ui";
import { MACRO_GROUPS, macroGroupLabel } from "@/lib/constants";
import { loadInsumos, loadMenuOptions, fmtProduce, fmtPortions } from "./_insumos";
import PrintButton from "./PrintButton";

export default async function ProducaoPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string; ids?: string | string[]; sel?: string }>;
}) {
  await requireArea("producao_insumos");
  const { inicio, fim, ids, sel } = await searchParams;

  const start = inicio ? new Date(inicio + "T00:00:00") : null;
  const end = fim ? new Date(fim + "T23:59:59") : null;

  // Dietas disponíveis no período (para o usuário escolher quais entram).
  const options = start && end ? await loadMenuOptions(start, end) : [];

  // IDs marcados na tela. Na primeira busca (sem seleção enviada) vêm todos;
  // depois que o usuário envia a seleção (sel=1), usamos só os marcados.
  const sentIds = ids ? (Array.isArray(ids) ? ids : [ids]) : [];
  const selecionou = sel === "1";
  const selectedIds = selecionou ? sentIds : options.map((o) => o.id);
  const selectedSet = new Set(selectedIds);

  const { aggs, menuCount } =
    start && end
      ? await loadInsumos(start, end, selectedIds)
      : { aggs: [], menuCount: 0 };

  const exportQuery = new URLSearchParams();
  if (inicio) exportQuery.set("inicio", inicio);
  if (fim) exportQuery.set("fim", fim);
  for (const id of selectedIds) exportQuery.append("ids", id);

  return (
    <div>
      <PageHeader
        title="Relação de produção"
        description="Subprodutos (pratos) a produzir, somando as dietas aprovadas selecionadas — com a quantidade total de cada um."
      />

      <Card className="p-5 mb-6 print:hidden">
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Início (entrega)</label>
            <input type="date" name="inicio" defaultValue={inicio} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Fim (entrega)</label>
            <input type="date" name="fim" defaultValue={fim} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <Button type="submit">Buscar dietas</Button>
        </form>
      </Card>

      {!start || !end ? (
        <Card className="p-8 text-center text-slate-500">
          Selecione um período para listar as dietas e gerar a relação de produção.
        </Card>
      ) : options.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">
          Nenhuma dieta <strong>aprovada</strong> com entrega neste período.
        </Card>
      ) : (
        <>
          {/* Seleção das dietas que entram na relação */}
          <Card className="p-5 mb-6 print:hidden">
            <form>
              <input type="hidden" name="inicio" value={inicio} />
              <input type="hidden" name="fim" value={fim} />
              <input type="hidden" name="sel" value="1" />
              <div className="flex items-center justify-between mb-3 gap-3">
                <h2 className="font-semibold">
                  Dietas do período{" "}
                  <span className="text-slate-400 font-normal">({options.length})</span>
                </h2>
                <Button type="submit">Gerar relação</Button>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Marque as dietas que você vai produzir e clique em <strong>Gerar relação</strong>.
                A relação de insumos abaixo considera só as marcadas.
              </p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {options.map((o) => (
                  <label
                    key={o.id}
                    className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      name="ids"
                      value={o.id}
                      defaultChecked={selectedSet.has(o.id)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-medium">{o.clientName}</span>
                      <span className="block text-xs text-slate-500">
                        {o.deliveryDate
                          ? new Date(o.deliveryDate).toLocaleDateString("pt-BR")
                          : "sem data"}
                        {" · "}
                        {o.mealLabel} · {o.quantity} ref.
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </form>
          </Card>

          {menuCount === 0 ? (
            <Card className="p-8 text-center text-slate-500">
              Nenhuma dieta selecionada. Marque ao menos uma acima e clique em{" "}
              <strong>Gerar relação</strong>.
            </Card>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-slate-600">
                  <Badge color="green">{menuCount} dieta(s) selecionada(s)</Badge>{" "}
                  no período de {start.toLocaleDateString("pt-BR")} a {end.toLocaleDateString("pt-BR")}.
                </div>
                <div className="flex gap-2 print:hidden">
                  <a
                    href={`/producao/export?${exportQuery.toString()}`}
                    className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-2 text-sm font-medium"
                  >
                    ⬇ Excel (CSV)
                  </a>
                  <PrintButton />
                </div>
              </div>

              <div className="hidden print:block mb-4 text-sm">
                <strong>Relação de produção</strong> — {start.toLocaleDateString("pt-BR")} a{" "}
                {end.toLocaleDateString("pt-BR")} · {menuCount} dieta(s).
              </div>

              <div className="space-y-6">
                {MACRO_GROUPS.map((g) => {
                  const items = aggs
                    .filter((a) => a.group === g.value)
                    .sort((a, b) => b.grams - a.grams);
                  if (items.length === 0) return null;
                  return (
                    <Card key={g.value} className="p-5 print:shadow-none print:border print:border-slate-300">
                      <h2 className="font-semibold mb-3">{macroGroupLabel(g.value)}</h2>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-100">
                            <th className="py-2 font-medium">Subproduto a produzir</th>
                            <th className="py-2 font-medium text-right">Refeições</th>
                            <th className="py-2 font-medium text-right">Total a produzir</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((a) => (
                            <tr key={a.name} className="border-b border-slate-50">
                              <td className="py-2">
                                <span className="font-medium">{a.name}</span>
                                {a.product && a.product !== a.name && (
                                  <span className="text-slate-400"> · {a.product}</span>
                                )}
                              </td>
                              <td className="py-2 text-right">{fmtPortions(a.portions)}</td>
                              <td className="py-2 text-right font-medium">{fmtProduce(a.grams)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
