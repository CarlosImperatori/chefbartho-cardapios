import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  WEEK_DAYS,
  MACRO_GROUPS,
  unitInfo,
  COMMERCIAL_TERMS,
  PIX_DISCOUNT_PCT,
} from "@/lib/constants";
import { mealsFor, parseMealLabels, mealLabel, menuMealTypeLabel } from "@/lib/menu";
import { parseExcludedDays } from "@/app/(app)/cardapios/_engine";
import { computeSlotPricing, parseSlotQuantities, slotKey, uniformPlanTotal } from "@/lib/slots";
import {
  formatBRL,
  round2,
  scaleGrams,
  effectiveFactor,
} from "@/lib/pricing";
import { MEAL_QUANTITIES } from "@/lib/constants";
import { notFound } from "next/navigation";
import Link from "next/link";
import PrintButton from "./PrintButton";

// Sempre renderiza com os dados atuais (gramatura/custos mudam após edições).
export const dynamic = "force-dynamic";

// Ficha do cardápio para impressão/PDF.
//   sem ?valores -> ficha de PRODUÇÃO (sem valores)
//   ?valores=1   -> versão COM os valores de 14/28/42 refeições
export default async function FichaProducaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ valores?: string }>;
}) {
  await requireArea("cardapios");
  const { id } = await params;
  const { valores } = await searchParams;
  const comValores = valores === "1";
  const menu = await prisma.menu.findUnique({
    where: { id },
    include: {
      client: true,
      nutritionist: true,
      items: {
        include: {
          preparation: {
            include: { ingredients: { include: { ingredient: true } } },
          },
        },
      },
    },
  });
  if (!menu) notFound();

  // Formata a gramatura de um ingrediente conforme a unidade (g/ml/un).
  const fmtAmount = (grams: number, unit: string) => {
    const u = unitInfo(unit).recipe;
    const n = Number.isInteger(grams)
      ? String(grams)
      : grams.toFixed(1).replace(".", ",");
    return u === "un" ? `${n} un` : `${n}${u}`;
  };

  // Desconto negociado autorizado (Crédito/VA/VR): detalhado para a quantidade
  // aprovada (sem desconto, % e valor, total com desconto).
  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  // Total já reflete a soma das quantidades por dia + desconto por volume.
  const aprovadaBruto = menu.totalPrice;
  const aprovadaDesc = round2((aprovadaBruto * neg) / 100);
  const aprovadaTotal = round2(aprovadaBruto - aprovadaDesc);

  const meals = mealsFor(menu.mealType);
  const mealLabels = parseMealLabels(menu.mealLabels);
  const excludedDays = parseExcludedDays(menu.excludedDays);
  const visibleDays = WEEK_DAYS.filter((d) => !excludedDays.includes(d.value));

  // Marmitas por dia/refeição (slot). O aumento interno entra embutido no preço
  // via fator efetivo e nunca aparece como linha separada.
  const slotPricing = computeSlotPricing(
    menu.items,
    parseSlotQuantities(menu.slotQuantities),
    menu.fixedExpense,
    effectiveFactor(menu.priceFactor, menu.increasePct),
    menu.quantity,
  );
  const slotQty = (meal: string, day: number) =>
    Math.round(slotPricing.perSlot.get(slotKey(day, meal))?.qty ?? 0);

  // Tabela de referência 14/28/42: mesmo cálculo por slot do resto do sistema.
  const slotUnits = [...slotPricing.perSlot.entries()]
    .sort(([a], [b]) => {
      const [da, ma] = a.split("-");
      const [dbb, mb] = b.split("-");
      return Number(da) - Number(dbb) || ma.localeCompare(mb);
    })
    .map(([, v]) => v.unit);
  const opcoes = MEAL_QUANTITIES.map((q) => {
    const price = uniformPlanTotal(slotUnits, q).total;
    return { q, price, each: q ? round2(price / q) : 0 };
  });

  // lookup[meal][day][group] = lista de pratos (pode haver mais de um por grupo/dia)
  type Dish = { name: string; grams: number; ings: { label: string; name: string }[] };
  const lookup: Record<string, Record<number, Record<string, Dish[]>>> = {};
  // Total de gramatura por dia (soma da gramatura da dieta de cada prato).
  const gramsByDay: Record<string, Record<number, number>> = {};
  for (const it of menu.items) {
    const prepTotal = it.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
    const effGrams = it.grams > 0 ? it.grams : prepTotal;
    lookup[it.mealType] ??= {};
    lookup[it.mealType][it.dayOfWeek] ??= {};
    (lookup[it.mealType][it.dayOfWeek][it.preparation.group] ??= []).push({
      name: it.preparation.name,
      grams: effGrams, // gramatura total da receita (soma dos ingredientes)
      ings: it.preparation.ingredients.map((pi) => ({
        label: fmtAmount(scaleGrams(pi.grams, prepTotal, effGrams), pi.ingredient.unit),
        name: pi.ingredient.name,
      })),
    });
    gramsByDay[it.mealType] ??= {};
    gramsByDay[it.mealType][it.dayOfWeek] =
      (gramsByDay[it.mealType][it.dayOfWeek] ?? 0) + effGrams;
  }
  const fmtGrams = (g: number) =>
    Number.isInteger(g) ? String(g) : g.toFixed(1).replace(".", ",");

  const fmtDate = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("pt-BR") : "—";

  // Observações/restrições do cliente (definidas pelo atendente) — devem sair na
  // ficha para a produção respeitar (sem glúten/lactose + restrições livres).
  const restrictionsInfo = [
    menu.client.celiac && "Sem glúten",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions.trim() && `Restrições: ${menu.client.restrictions.trim()}`,
  ].filter(Boolean) as string[];

  return (
    <div className="min-h-screen bg-white text-slate-900 p-6 print:p-0">
      {/* Barra de ações (escondida na impressão) */}
      <div className="max-w-4xl mx-auto mb-4 flex items-center justify-between print:hidden">
        <Link href={`/cardapios/${menu.id}`} className="text-sm text-slate-600 hover:underline">
          ← Voltar ao cardápio
        </Link>
        <PrintButton />
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/chef-bartho-logo.png" alt="Chef Barthô" className="h-14 w-auto" />
            <div>
              <h1 className="text-xl lowercase text-green">
                {comValores ? "Cardápio · Valores" : "Ficha de Produção"}
              </h1>
              <p className="eyebrow text-sage">chef barthô pet foods</p>
            </div>
          </div>
          <div className="text-right text-sm">
            <p><strong>Entrega:</strong> {fmtDate(menu.deliveryDate)}</p>
            <p><strong>Refeição:</strong> {menuMealTypeLabel(menu.mealType, mealLabels)}</p>
            {menu.nutritionist && (
              <p>
                <strong>Nutricionista:</strong> {menu.nutritionist.name}
                {menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}
              </p>
            )}
          </div>
        </div>

        {/* Aviso ao cliente (só na versão COM valores): prazo de 24h para manter
            a data de entrega. Destacado, logo abaixo da data. */}
        {comValores && (
          <div className="mb-5 border-2 border-orange rounded-lg bg-butter/40 p-3 text-center print:border-orange">
            <span className="block text-[11px] uppercase tracking-wide text-orange-2 font-bold mb-0.5">
              ⏰ Importante — prazo para manter a data de entrega
            </span>
            <strong className="text-[15px] text-bordo">
              Para manter esta data de entrega, o pagamento do sinal e a confirmação
              devem ser efetuados em até 24 horas.
            </strong>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 mb-5 text-sm">
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Cliente</span>
            <strong>{menu.clientNameOverride.trim() || menu.client.name}</strong>
          </div>
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Total de marmitas</span>
            <strong>{menu.quantity} refeições</strong>
          </div>
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Distribuição</span>
            <strong>por dia (ver tabela)</strong>
          </div>
        </div>

        {restrictionsInfo.length > 0 && (
          <div className="mb-5 border-2 border-slate-800 rounded p-3 text-sm print:border-slate-900">
            <span className="block text-[11px] uppercase text-slate-600 font-semibold mb-0.5">
              ⚠️ Observações / Restrições
            </span>
            <strong className="text-[15px]">{restrictionsInfo.join(" · ")}</strong>
          </div>
        )}

        {/* Observação interna — só na ficha de produção (sem valores). */}
        {!comValores && menu.internalNote.trim() && (
          <div className="mb-5 border-2 border-slate-800 rounded p-3 text-sm print:border-slate-900">
            <span className="block text-[11px] uppercase text-slate-600 font-semibold mb-0.5">
              📝 Observação interna
            </span>
            <span className="whitespace-pre-wrap">{menu.internalNote.trim()}</span>
          </div>
        )}

        {comValores && (
          <div className="mb-5">
            <h2 className="font-semibold mb-2">Valores</h2>
            <div className="grid grid-cols-3 gap-3 text-sm">
              {opcoes.map((o) => (
                <div
                  key={o.q}
                  className={`border rounded p-3 text-center ${
                    o.q === menu.quantity ? "border-emerald-500 bg-emerald-50" : "border-slate-300"
                  }`}
                >
                  <div className="text-[11px] uppercase text-slate-500">{o.q} refeições</div>
                  <div className="text-lg font-bold">{formatBRL(o.price)}</div>
                  <div className="text-[11px] text-slate-500">{formatBRL(o.each)} / refeição</div>
                  {o.q === menu.quantity && (
                    <div className="text-[11px] text-emerald-700">aprovado</div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 border border-slate-400 rounded p-3 text-sm max-w-xs bg-slate-50">
              <div className="text-[11px] uppercase text-slate-500 mb-1">
                Total do pedido — {menu.quantity} refeições
              </div>
              {neg > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Valor sem desconto</span>
                    <span>{formatBRL(aprovadaBruto)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Desconto ({neg}%)</span>
                    <span>- {formatBRL(aprovadaDesc)}</span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-slate-200 mt-1 pt-1">
                    <span>Total com desconto</span>
                    <span>{formatBRL(aprovadaTotal)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Desconto válido para Crédito, VA ou VR. No PIX, {PIX_DISCOUNT_PCT}% à vista.
                  </p>
                </>
              ) : (
                <div className="flex justify-between font-bold">
                  <span>Total</span>
                  <span>{formatBRL(aprovadaBruto)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {meals.map((meal) => {
          // Só os dias com quantidade > 0 aparecem (0 = não faz parte do pedido).
          const daysForMeal = visibleDays.filter((d) => slotQty(meal, d.value) > 0);
          if (daysForMeal.length === 0) return null;
          return (
          <div key={meal} className="mb-5">
            <h2 className="font-semibold mb-2">
              {meal === "ALMOCO" ? "🍽️" : "🌙"} {mealLabel(meal, mealLabels)}
            </h2>
            <table className="w-full text-sm border border-slate-400 border-collapse">
              <thead>
                <tr>
                  <th className="border border-slate-400 px-2 py-1 text-left bg-slate-100 w-24">Dia</th>
                  {MACRO_GROUPS.map((g) => (
                    <th key={g.value} className="border border-slate-400 px-2 py-1 text-left bg-slate-100">
                      {g.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {daysForMeal.map((d) => (
                  <tr key={d.value}>
                    <td className="border border-slate-400 px-2 py-1 font-medium align-top">
                      {d.label}
                      <div className="text-[11px] font-normal text-emerald-700">
                        {slotQty(meal, d.value)} marmita(s)
                      </div>
                      {gramsByDay[meal]?.[d.value] != null && (
                        <div className="text-[11px] font-normal text-slate-500">
                          Total: {fmtGrams(gramsByDay[meal][d.value])}g
                        </div>
                      )}
                    </td>
                    {MACRO_GROUPS.map((g) => {
                      const dishes = lookup[meal]?.[d.value]?.[g.value] ?? [];
                      return (
                        <td key={g.value} className="border border-slate-400 px-2 py-1 align-top">
                          {dishes.length > 0 ? (
                            <div className="space-y-1.5">
                              {dishes.map((dish, di) => (
                                <div key={di}>
                                  <div className="font-medium">
                                    {dish.name}{" "}
                                    <span className="text-[11px] font-normal text-slate-500">· {fmtGrams(dish.grams)}g</span>
                                  </div>
                                  {dish.ings.length > 0 && (
                                    <ul className="mt-0.5 text-[11px] text-slate-600 leading-snug">
                                      {dish.ings.map((ing, i) => (
                                        <li key={i}>
                                          {ing.label} {ing.name}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          );
        })}

        <p className="text-xs text-slate-500 mt-6 print:mt-10">
          Total: {menu.quantity} refeições · {menuMealTypeLabel(menu.mealType, mealLabels)} ·
          {" "}Entrega {fmtDate(menu.deliveryDate)}
        </p>

        <div className="mt-4 border-t border-slate-300 pt-3 text-[11px] text-slate-600">
          {COMMERCIAL_TERMS}
        </div>
      </div>
    </div>
  );
}
