import { prisma } from "@/lib/prisma";
import {
  WEEK_DAYS,
  MACRO_GROUPS,
  macroGroupLabel,
  unitInfo,
  PIX_DISCOUNT_PCT,
} from "@/lib/constants";
import { formatBRL, round2, scaleGrams, effectiveFactor } from "@/lib/pricing";
import { mealsFor, parseMealLabels, mealLabel, menuMealTypeLabel } from "@/lib/menu";
import { parseExcludedDays } from "@/app/(app)/cardapios/_engine";
import { computeSlotPricing, parseSlotQuantities, slotKey } from "@/lib/slots";
import { notFound } from "next/navigation";
import ClientApprovalActions from "./ClientApprovalActions";
import LinkGuard from "./LinkGuard";

export const dynamic = "force-dynamic";

export default async function AprovarPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const menu = await prisma.menu.findUnique({
    where: { publicToken: token },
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
      payment: true,
    },
  });
  if (!menu) notFound();

  // Ao abrir o link, marca como "Visualizado pelo cliente" (só na 1ª vez, a
  // partir de ENVIADO — não sobrescreve aprovado/reprovado/alteração).
  if (menu.status === "ENVIADO") {
    await prisma.menu.update({
      where: { id: menu.id },
      data: { status: "VISUALIZADO", viewedAt: new Date() },
    });
    menu.status = "VISUALIZADO";
  }

  // Formata a gramatura de um ingrediente conforme a unidade (g/ml/un).
  const fmtAmount = (grams: number, unit: string) => {
    const u = unitInfo(unit).recipe;
    const n = Number.isInteger(grams)
      ? String(grams)
      : grams.toFixed(1).replace(".", ",");
    return u === "un" ? `${n} un` : `${n}${u}`;
  };

  const meals = mealsFor(menu.mealType);
  const mealLabels = parseMealLabels(menu.mealLabels);
  type Dish = { name: string; grams: number; ings: { label: string; name: string }[] };
  const lookup: Record<string, Record<string, Record<number, Dish[]>>> = {};
  // Total de gramatura por dia (soma da gramatura da dieta de cada prato).
  const gramsByDay: Record<string, Record<number, number>> = {};
  for (const it of menu.items) {
    const prepTotal = it.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
    const effGrams = it.grams > 0 ? it.grams : prepTotal;
    lookup[it.mealType] ??= {};
    lookup[it.mealType][it.preparation.group] ??= {};
    (lookup[it.mealType][it.preparation.group][it.dayOfWeek] ??= []).push({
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
  const groupsPresent = MACRO_GROUPS.filter((g) =>
    menu.items.some((it) => it.preparation.group === g.value),
  );
  const excludedDays = parseExcludedDays(menu.excludedDays);
  const visibleDays = WEEK_DAYS.filter((d) => !excludedDays.includes(d.value));
  const fmtGrams = (g: number) =>
    Number.isInteger(g) ? String(g) : g.toFixed(1).replace(".", ",");

  // Desconto negociado autorizado. No PIX, SOMA com o desconto do PIX (acumulam).
  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  const approvedDiscountPct =
    menu.clientPaymentMethod === "PIX"
      ? Math.min(100, PIX_DISCOUNT_PCT + neg)
      : neg;
  const aprovadoBruto = menu.totalPrice;
  const aprovadoDesc = round2((aprovadoBruto * approvedDiscountPct) / 100);
  const aprovadoTotal = round2(aprovadoBruto - aprovadoDesc);

  // Sinal de 20% (1ª compra): só cobra se o cliente está flegado como 1ª compra
  // E ainda não tem NENHUMA dieta aprovada. Se já tem, não cobra mesmo flegado.
  const approvedCount = await prisma.menu.count({
    where: { clientId: menu.clientId, status: "APROVADO" },
  });
  const chargeSignal = menu.client.firstPurchase && approvedCount === 0;

  // Slots (dia/refeição) com pratos, para o cliente escolher a quantidade de cada.
  // O aumento interno entra embutido no preço de cada marmita (via fator efetivo)
  // e nunca é exibido como linha separada ao cliente.
  const slotPricing = computeSlotPricing(
    menu.items,
    parseSlotQuantities(menu.slotQuantities),
    menu.fixedExpense,
    effectiveFactor(menu.priceFactor, menu.increasePct),
    menu.quantity,
    false,
  );
  const slotQty = (meal: string, day: number) =>
    Math.round(slotPricing.perSlot.get(slotKey(day, meal))?.qty ?? 0);
  const clientSlots = meals.flatMap((meal) =>
    visibleDays
      .filter((d) => slotPricing.perSlot.has(slotKey(d.value, meal)))
      .map((d) => {
        const p = slotPricing.perSlot.get(slotKey(d.value, meal))!;
        // Sabores (pratos) do dia/refeição, na ordem dos grupos macro.
        const dishes = groupsPresent.flatMap((g) =>
          (lookup[meal]?.[g.value]?.[d.value] ?? []).map((dish) => dish.name),
        );
        return {
          key: slotKey(d.value, meal),
          dayLabel: d.label,
          mealLabel: mealLabel(meal, mealLabels),
          unit: round2(p.unit),
          qty: Math.round(p.qty),
          dishes,
        };
      }),
  );

  const restrictionsInfo = [
    menu.client.celiac && "Sem glúten",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions && `Restrições: ${menu.client.restrictions}`,
  ].filter(Boolean) as string[];

  // Nome exibido nesta dieta (override do cardápio ou o do cadastro).
  const clientName = menu.clientNameOverride.trim() || menu.client.name;

  return (
    <div className="flex-1 bg-slate-50">
      <LinkGuard watermark={clientName} />
      <header className="bg-green text-white">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="h-10 w-10 bg-orange text-white grid place-items-center font-display">
            CB
          </div>
          <div>
            <p className="font-display lowercase leading-tight">chef</p>
            <p className="eyebrow text-butter leading-tight">barthô</p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <div>
          <h1 className="text-2xl lowercase text-green">Olá, {clientName.split(" ")[0]}!</h1>
          <p className="text-slate-600">
            Preparamos seu cardápio de {menuMealTypeLabel(menu.mealType, mealLabels).toLowerCase()}. Confira abaixo e nos diga se está tudo certo.
          </p>
        </div>

        {restrictionsInfo.length > 0 && (
          <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Considerações da sua dieta: {restrictionsInfo.join(" · ")}
          </div>
        )}

        {menu.status === "APROVADO" && (
          <div className="space-y-3">
            <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 space-y-1">
              <div>
                ✅ Cardápio aprovado! Quantidade escolhida: <strong>{menu.quantity} refeições</strong>.
              </div>
              {aprovadoDesc > 0 ? (
                <>
                  <div className="flex justify-between"><span>Valor sem desconto</span><span>{formatBRL(aprovadoBruto)}</span></div>
                  <div className="flex justify-between"><span>Desconto ({approvedDiscountPct}%)</span><span>- {formatBRL(aprovadoDesc)}</span></div>
                  <div className="flex justify-between font-semibold border-t border-emerald-200 pt-1"><span>Total com desconto</span><span>{formatBRL(aprovadoTotal)}</span></div>
                </>
              ) : (
                <div className="flex justify-between font-semibold"><span>Total</span><span>{formatBRL(aprovadoBruto)}</span></div>
              )}
            </div>
            <p className="text-sm text-slate-500">
              Em breve enviaremos as instruções de pagamento.
            </p>
          </div>
        )}
        {menu.status === "REPROVADO" && (
          <div className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            Cardápio recusado. Nossa equipe entrará em contato.
          </div>
        )}

        {/* Grade semanal (somente leitura) */}
        {meals.map((meal) => {
          // Só os dias com quantidade > 0 aparecem.
          const daysForMeal = visibleDays.filter((d) => slotQty(meal, d.value) > 0);
          if (daysForMeal.length === 0) return null;
          return (
          <div key={meal} className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className="font-semibold mb-3">
              {meal === "ALMOCO" ? "🍽️" : "🌙"} {mealLabel(meal, mealLabels)}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr>
                    <th className="text-left py-2 px-2 text-slate-500 font-medium border-b border-slate-200">Grupo</th>
                    {daysForMeal.map((d) => (
                      <th key={d.value} className="text-left py-2 px-2 text-slate-500 font-medium border-b border-slate-200">
                        {d.short}
                        <span className="block text-[10px] font-normal text-emerald-700">{slotQty(meal, d.value)}x</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groupsPresent.map((g) => (
                    <tr key={g.value}>
                      <td className="py-2 px-2 font-medium border-b border-slate-100 align-top">{macroGroupLabel(g.value)}</td>
                      {daysForMeal.map((d) => {
                        const dishes = lookup[meal]?.[g.value]?.[d.value] ?? [];
                        return (
                          <td key={d.value} className="py-2 px-2 border-b border-slate-100 align-top">
                            {dishes.length > 0 ? (
                              <div className="space-y-1.5">
                                {dishes.map((dish, di) => (
                                  <div key={di}>
                                    <div className="font-medium">
                                      {dish.name}{" "}
                                      <span className="text-xs font-normal text-slate-400">· {fmtGrams(dish.grams)}g</span>
                                    </div>
                                    {dish.ings.length > 0 && (
                                      <ul className="mt-0.5 text-xs text-slate-500 leading-snug">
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
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr>
                    <td className="py-2 px-2 font-semibold border-t-2 border-slate-200 text-slate-700">
                      Gramatura total
                    </td>
                    {daysForMeal.map((d) => (
                      <td
                        key={d.value}
                        className="py-2 px-2 font-semibold border-t-2 border-slate-200 text-slate-700"
                      >
                        {gramsByDay[meal]?.[d.value] != null
                          ? `${fmtGrams(gramsByDay[meal][d.value])}g`
                          : "—"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          );
        })}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
          {menu.nutritionist && (
            <div className="flex justify-between pb-2 mb-2 border-b border-slate-100">
              <span className="text-slate-500">Nutricionista</span>
              <span className="font-medium">
                {menu.nutritionist.name}
                {menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Data de entrega</span>
            <span className="font-medium">
              {menu.deliveryDate ? menu.deliveryDate.toLocaleDateString("pt-BR") : "a combinar"}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">A data de entrega é definida pela Chef Barthô.</p>
          {/* Aviso destacado: prazo de 24h para manter a data de entrega. */}
          <div className="mt-3 rounded-xl border-2 border-orange bg-butter/40 p-3 text-center">
            <span className="block text-[11px] uppercase tracking-wide text-orange-2 font-bold mb-0.5">
              ⏰ Importante
            </span>
            <strong className="text-bordo">
              Para manter esta data de entrega, o pagamento do sinal e a confirmação
              devem ser efetuados em até 24 horas.
            </strong>
          </div>
        </div>

        {/* Ações do cliente (apenas se ainda não respondeu/aprovou) */}
        {menu.status !== "APROVADO" && menu.status !== "REPROVADO" && (
          <ClientApprovalActions
            token={token}
            slots={clientSlots}
            isFirstPurchase={menu.client.firstPurchase}
            negotiatedPct={neg}
            chargeSignal={chargeSignal}
          />
        )}
      </main>

      <footer className="max-w-3xl mx-auto px-4 py-6 text-center text-xs text-slate-400">
        Chef Barthô · Este link é pessoal e exclusivo do seu pedido.
      </footer>
    </div>
  );
}
