import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, Button, LinkButton } from "@/components/ui";
import {
  MACRO_GROUPS,
  macroGroupLabel,
  INGREDIENT_UNITS,
  unitInfo,
  WRAP_PRODUCT,
} from "@/lib/constants";
import {
  formatBRL,
  formatBRLFine,
  pricePerUnit,
  preparationCost,
  ingredientCost,
} from "@/lib/pricing";
import { getPriceFactor, getFixedExpense, getDefaultGramsByGroup, getPlanDiscounts } from "@/lib/settings";
import { updateIngredient, toggleIngredient } from "./actions";
import NewIngredientForm from "./NewIngredientForm";
import ImportIngredientsForm from "./ImportIngredientsForm";
import PricingForm from "./PricingForm";

export default async function IngredientesPage({
  searchParams,
}: {
  searchParams: Promise<{ sim?: string }>;
}) {
  await requireArea("ingredientes");
  const { sim } = await searchParams;
  // Quantidade de refeições a simular (vazio = sem simulação).
  const qtdSim = Math.floor(Number(sim));
  const simular = Number.isFinite(qtdSim) && qtdSim > 0 && qtdSim <= 9999 ? qtdSim : 0;

  const [ingredients, priceFactor, fixedExpense, defaultGrams, planDiscounts, preps] = await Promise.all([
    prisma.ingredient.findMany({ orderBy: [{ group: "asc" }, { name: "asc" }] }),
    getPriceFactor(),
    getFixedExpense(),
    getDefaultGramsByGroup(),
    getPlanDiscounts(),
    simular
      ? prisma.preparation.findMany({
          where: { active: true, product: { not: WRAP_PRODUCT } },
          orderBy: [{ group: "asc" }, { name: "asc" }],
          include: { ingredients: { include: { ingredient: true } } },
        })
      : Promise.resolve([]),
  ]);

  // Quantidade formatada por unidade (g/ml/un); acima de 1000 mostra kg/L.
  const fmtQty = (amount: number, unit: string) => {
    const u = unitInfo(unit).recipe;
    if ((u === "g" || u === "ml") && amount >= 1000) {
      return (
        (amount / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) +
        (u === "g" ? " kg" : " L")
      );
    }
    const n = Number.isInteger(amount)
      ? String(amount)
      : amount.toFixed(1).replace(".", ",");
    return `${n} ${u}`;
  };

  // Simulação: custo unitário de cada prato e o custo dos seus ingredientes
  // para a quantidade pedida.
  const simPreps = preps.map((p) => {
    const unitCost = preparationCost(
      p.ingredients.map((pi) => ({
        amount: pi.grams,
        price: pi.ingredient.price,
        netMeasure: pi.ingredient.netMeasure,
        unit: pi.ingredient.unit,
      })),
    );
    return {
      id: p.id,
      name: p.name,
      group: p.group,
      unitCost,
      costForN: unitCost * simular,
      ings: p.ingredients.map((pi) => ({
        name: pi.ingredient.name,
        qtyLabel: fmtQty(pi.grams * simular, pi.ingredient.unit),
        unitQtyLabel: fmtQty(pi.grams, pi.ingredient.unit),
        costForN:
          ingredientCost({
            amount: pi.grams,
            price: pi.ingredient.price,
            netMeasure: pi.ingredient.netMeasure,
            unit: pi.ingredient.unit,
          }) * simular,
      })),
    };
  });

  const cls = "rounded-md border border-slate-200 px-2 py-1";

  return (
    <div>
      <PageHeader
        title="Ingredientes e precificação"
        description="Informe o Valor do kg, o Peso bruto e o Peso líquido (em g/ml). Valor da grama = Valor do kg ÷ Peso líquido."
        action={
          <LinkButton href="/ingredientes/export" variant="secondary">
            ⬇ Exportar planilha
          </LinkButton>
        }
      />

      {/* Precificação do cardápio: despesa fixa + fator */}
      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-1">Precificação do cardápio</h2>
        <p className="text-sm text-slate-500 mb-3">
          Preço de cada refeição = (custo dos insumos + despesa fixa) ÷ fator.
          Ex.: (R$ 4,85 + R$ 7,00) ÷ 0,40 = {formatBRL((4.85 + 7) / 0.4)}.
        </p>
        <PricingForm
          fixedExpense={fixedExpense}
          priceFactor={priceFactor}
          defaultGrams={defaultGrams}
          planDiscounts={planDiscounts}
        />
        <p className="text-xs text-slate-400 mt-2">
          Vale para os próximos cardápios gerados/regerados. Cardápios já criados
          mantêm os valores usados na geração. A gramatura por grupo é o padrão
          quando o prato não tem gramatura da dieta.
        </p>
      </Card>

      {/* Simulador: custo por prato e por ingrediente para N refeições */}
      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-1">Simulador de custo</h2>
        <p className="text-sm text-slate-500 mb-3">
          Informe quantas refeições você vai produzir e veja o custo unitário de cada
          prato e o quanto/quanto custa cada ingrediente para essa quantidade.
        </p>
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Quantidade de refeições</label>
            <input
              type="number"
              name="sim"
              min={1}
              max={9999}
              defaultValue={simular || ""}
              placeholder="ex.: 10"
              className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit">Simular</Button>
        </form>

        {simular > 0 && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-500">
              Custos para <strong>{simular}</strong> porções de cada prato. O custo do
              prato não inclui a despesa fixa (ela entra uma vez por refeição).
            </p>
            {simPreps.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma preparação ativa.</p>
            ) : (
              simPreps.map((p) => (
                <div key={p.id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <span className="font-medium">{p.name}</span>
                      <span className="text-xs text-slate-400"> · {macroGroupLabel(p.group)}</span>
                    </div>
                    <div className="text-right whitespace-nowrap">
                      <div className="text-[11px] text-slate-500">
                        {formatBRL(p.unitCost)} / unidade
                      </div>
                      <div className="text-sm font-semibold text-emerald-700">
                        {formatBRL(p.costForN)} p/ {simular}
                      </div>
                    </div>
                  </div>
                  {p.ings.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                      {p.ings.map((i, idx) => (
                        <li key={idx} className="flex justify-between gap-3">
                          <span>
                            {i.name}{" "}
                            <span className="text-slate-400">
                              ({i.unitQtyLabel}/un → {i.qtyLabel})
                            </span>
                          </span>
                          <span className="whitespace-nowrap">{formatBRL(i.costForN)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </Card>

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-3">Novo ingrediente</h2>
        <NewIngredientForm />
      </Card>

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-1">Importar ingredientes (planilha)</h2>
        <p className="text-sm text-slate-500 mb-3">
          Suba o CSV exportado em <strong>Ingredientes → Exportar planilha</strong> (de outra loja/sistema)
          e escolha os grupos. Útil para trazer carboidratos, legumes e leguminosos já cadastrados.
        </p>
        <ImportIngredientsForm />
      </Card>

      <div className="space-y-6">
        {MACRO_GROUPS.map((group) => {
          const items = ingredients.filter((i) => i.group === group.value);
          return (
            <Card key={group.value} className="p-5">
              <h2 className="font-semibold mb-3">{macroGroupLabel(group.value)}</h2>
              {items.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum ingrediente neste grupo.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[900px]">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-100">
                        <th className="py-2 font-medium">Ingrediente</th>
                        <th className="py-2 font-medium w-28">Unidade</th>
                        <th className="py-2 font-medium w-24" title="Valor do kg/L">Valor kg</th>
                        <th className="py-2 font-medium w-20" title="peso bruto (g/ml)">P. bruto</th>
                        <th className="py-2 font-medium w-20" title="peso líquido (g/ml)">P. líquido</th>
                        <th className="py-2 font-medium w-16 text-center">Glúten</th>
                        <th className="py-2 font-medium w-16 text-center">Lactose</th>
                        <th className="py-2 font-medium w-28 text-right" title="valor do kg ÷ peso líquido">Valor/{`grama`}</th>
                        <th className="py-2 font-medium w-28 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i) => {
                        const info = unitInfo(i.unit);
                        const perUnit = pricePerUnit(i.price, i.netMeasure);
                        return (
                          <tr key={i.id} className={`border-b border-slate-50 ${i.active ? "" : "opacity-50"}`}>
                            <td className="py-1.5">
                              <form action={updateIngredient} id={`f-${i.id}`} className="contents">
                                <input type="hidden" name="id" value={i.id} />
                                <input type="hidden" name="group" value={i.group} />
                                <input name="name" defaultValue={i.name} className={`w-full ${cls}`} />
                              </form>
                            </td>
                            <td className="py-1.5">
                              <select form={`f-${i.id}`} name="unit" defaultValue={i.unit} className={`w-24 bg-white ${cls}`}>
                                {INGREDIENT_UNITS.map((u) => (
                                  <option key={u.value} value={u.value}>{u.value}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5">
                              <input form={`f-${i.id}`} name="price" defaultValue={i.price} inputMode="decimal" className={`w-24 ${cls}`} />
                            </td>
                            <td className="py-1.5">
                              <input form={`f-${i.id}`} name="grossMeasure" defaultValue={i.grossMeasure} inputMode="decimal" className={`w-20 ${cls}`} />
                            </td>
                            <td className="py-1.5">
                              <input form={`f-${i.id}`} name="netMeasure" defaultValue={i.netMeasure} inputMode="decimal" className={`w-20 ${cls}`} />
                            </td>
                            <td className="py-1.5 text-center">
                              <input form={`f-${i.id}`} type="checkbox" name="containsGluten" defaultChecked={i.containsGluten} />
                            </td>
                            <td className="py-1.5 text-center">
                              <input form={`f-${i.id}`} type="checkbox" name="containsLactose" defaultChecked={i.containsLactose} />
                            </td>
                            <td className="py-1.5 text-right font-medium whitespace-nowrap">
                              {formatBRLFine(perUnit)}/{info.measure}
                            </td>
                            <td className="py-1.5 text-right whitespace-nowrap">
                              <button form={`f-${i.id}`} type="submit" className="text-emerald-700 hover:underline mr-3">Salvar</button>
                              <form action={toggleIngredient} className="inline">
                                <input type="hidden" name="id" value={i.id} />
                                <button className="text-slate-400 hover:text-slate-700">
                                  {i.active ? "Desativar" : "Ativar"}
                                </button>
                              </form>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-slate-400 mt-4">
        <Badge>Dica</Badge> <strong>Valor da grama</strong> = Valor do kg ÷ Peso líquido (g).
        Ex.: R$ 34,00 ÷ 800 g = R$ 0,0425/g. Na receita: gramatura × valor da grama,
        somando todos os ingredientes.
      </p>
    </div>
  );
}
