import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, LinkButton } from "@/components/ui";
import { macroGroupLabel } from "@/lib/constants";
import { preparationCost, formatBRL } from "@/lib/pricing";
import { togglePreparation } from "./actions";
import ReplicateButton from "./ReplicateButton";
import Link from "next/link";

export default async function PreparacoesPage() {
  await requireArea("preparacoes");
  const preparations = await prisma.preparation.findMany({
    orderBy: [{ product: "asc" }, { name: "asc" }],
    include: { ingredients: { include: { ingredient: true } } },
  });

  const products = [...new Set(preparations.map((p) => p.product))];

  return (
    <div>
      <PageHeader
        title="Preparações (produto → subproduto)"
        description="Cada produto (Carne, Frango...) tem subprodutos (Strogonoff, Picadinho...). O subproduto é o que aparece no cardápio. O preço é calculado pelos ingredientes."
        action={
          <div className="flex items-center gap-2">
            <LinkButton href="/preparacoes/export" variant="secondary">
              ⬇ Exportar planilha
            </LinkButton>
            <LinkButton href="/preparacoes/novo">+ Nova preparação</LinkButton>
          </div>
        }
      />

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-1">Replicar ingredientes em preparações</h2>
        <p className="text-sm text-slate-500 mb-3">
          Cria uma preparação para cada ingrediente cadastrado (Produto base = Subproduto = nome do
          ingrediente, grupo do ingrediente, 1 ingrediente de mesmo nome com 100 por porção).
          Já existentes são ignoradas.
        </p>
        <ReplicateButton />
      </Card>

      {preparations.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">
          Nenhuma preparação cadastrada.{" "}
          <Link href="/preparacoes/novo" className="text-emerald-600">Criar a primeira</Link>.
        </Card>
      ) : (
        <div className="space-y-6">
          {products.map((product) => (
            <Card key={product} className="p-5">
              <h2 className="font-semibold mb-3">{product}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-100">
                      <th className="py-2 font-medium">Subproduto</th>
                      <th className="py-2 font-medium">Grupo</th>
                      <th className="py-2 font-medium">Restrições</th>
                      <th className="py-2 font-medium text-right">Custo insumos</th>
                      <th className="py-2 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preparations
                      .filter((p) => p.product === product)
                      .map((p) => {
                        const cost = preparationCost(
                          p.ingredients.map((pi) => ({
                            amount: pi.grams,
                            unit: pi.ingredient.unit,
                            price: pi.ingredient.price,
                            netMeasure: pi.ingredient.netMeasure,
                          })),
                        );
                        return (
                          <tr key={p.id} className={`border-b border-slate-50 ${p.active ? "" : "opacity-50"}`}>
                            <td className="py-2 font-medium">
                              <Link href={`/preparacoes/${p.id}`} className="text-emerald-700 hover:underline">
                                {p.name}
                              </Link>
                            </td>
                            <td className="py-2">{macroGroupLabel(p.group)}</td>
                            <td className="py-2 space-x-1">
                              {p.containsGluten && <Badge color="amber">Glúten</Badge>}
                              {p.containsLactose && <Badge color="amber">Lactose</Badge>}
                              {!p.containsGluten && !p.containsLactose && (
                                <span className="text-slate-400 text-xs">—</span>
                              )}
                            </td>
                            <td className="py-2 text-right">{formatBRL(cost)}</td>
                            <td className="py-2 text-right whitespace-nowrap">
                              <Link href={`/preparacoes/${p.id}`} className="text-emerald-700 hover:underline mr-3">Editar</Link>
                              <form action={togglePreparation} className="inline">
                                <input type="hidden" name="id" value={p.id} />
                                <button className="text-slate-400 hover:text-slate-700">
                                  {p.active ? "Desativar" : "Ativar"}
                                </button>
                              </form>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
