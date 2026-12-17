import { prisma } from "@/lib/prisma";
import {
  MACRO_GROUPS,
  macroGroupLabel,
  unitInfo,
  PIX_DISCOUNT_PCT,
  planLabel,
  PLANS,
} from "@/lib/constants";
import { formatBRL, round2, mealPrice, effectiveFactor } from "@/lib/pricing";
import { getPlanDiscounts } from "@/lib/settings";
import { parseSlotQuantities } from "@/lib/slots";
import { effectiveRecipeQtys } from "@/app/(app)/cardapios/_chef";
import { notFound } from "next/navigation";
import ClientApprovalChef, { type RecipeOption } from "./ClientApprovalChef";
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
          preparation: { include: { ingredients: { include: { ingredient: true } } } },
        },
      },
    },
  });
  if (!menu) notFound();

  if (menu.status === "ENVIADO") {
    await prisma.menu.update({ where: { id: menu.id }, data: { status: "VISUALIZADO", viewedAt: new Date() } });
    menu.status = "VISUALIZADO";
  }

  const fmtAmount = (grams: number, unit: string) => {
    const u = unitInfo(unit).recipe;
    const n = Number.isInteger(grams) ? String(grams) : grams.toFixed(1).replace(".", ",");
    return u === "un" ? `${n} un` : `${n}${u}`;
  };

  // Receitas (opções) = itens por receita (dayOfWeek) e grupo.
  const allItems = menu.items.map((it) => {
    const ing = it.preparation.ingredients[0]?.ingredient;
    return {
      recipeIndex: it.dayOfWeek,
      group: ing?.group ?? it.preparation.group,
      name: ing?.name ?? it.preparation.name,
      grams: it.grams,
      unit: ing?.unit ?? "KG",
      cost: it.costPerMeal,
    };
  });
  const recipeIdx = [...new Set(allItems.map((r) => r.recipeIndex))].sort((a, b) => a - b);
  const itemsOf = (idx: number) => allItems.filter((r) => r.recipeIndex === idx);

  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  const recipeQtys = effectiveRecipeQtys(slotMap, recipeIdx, menu.planType);
  const qtyOf = (idx: number) => recipeQtys.get(idx) ?? 0;
  const pricePortionOf = (idx: number) =>
    mealPrice(itemsOf(idx).reduce((a, r) => a + r.cost, 0), menu.fixedExpense, effFator);

  // Dados das receitas para o cliente (com preço por porção e qtd padrão).
  const planDiscounts = await getPlanDiscounts();
  const plans = PLANS.map((p) => ({ value: p.value, label: p.label, pct: planDiscounts[p.value] ?? 0 }));
  const recipesForClient: RecipeOption[] = recipeIdx.map((idx, pos) => ({
    index: idx,
    label: recipeIdx.length > 1 ? `Receita ${pos + 1}` : "Receita",
    perPortion: pricePortionOf(idx),
    defaultQty: qtyOf(idx),
    groups: MACRO_GROUPS.filter((g) => itemsOf(idx).some((r) => r.group === g.value)).map((g) => ({
      label: macroGroupLabel(g.value),
      items: itemsOf(idx)
        .filter((r) => r.group === g.value)
        .map((r) => ({ name: r.name, amount: fmtAmount(r.grams, r.unit) })),
    })),
  }));
  const editable = menu.status !== "APROVADO" && menu.status !== "REPROVADO";

  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  const approvedDiscountPct = menu.clientPaymentMethod === "PIX" ? Math.min(100, PIX_DISCOUNT_PCT + neg) : neg;
  const aprovadoBruto = menu.totalPrice;
  const aprovadoDesc = round2((aprovadoBruto * approvedDiscountPct) / 100);
  const aprovadoTotal = round2(aprovadoBruto - aprovadoDesc);

  const approvedCount = await prisma.menu.count({ where: { clientId: menu.clientId, status: "APROVADO" } });
  const chargeSignal = menu.client.firstPurchase && approvedCount === 0;

  const clientName = menu.clientNameOverride.trim() || menu.client.name;
  const restrictionsInfo = [
    menu.client.celiac && "Sem glúten",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions && `Restrições: ${menu.client.restrictions}`,
  ].filter(Boolean) as string[];

  return (
    <div className="flex-1 bg-slate-50">
      <LinkGuard watermark={clientName} />
      <header className="bg-green text-white">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/chef-bartho-logo.png" alt="Chef Barthô" className="h-12 w-auto bg-white rounded-lg p-1" />
          <div>
            <p className="font-display lowercase leading-tight">chef barthô</p>
            <p className="eyebrow text-butter leading-tight">pet foods</p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <div>
          <h1 className="text-2xl lowercase text-green">Olá, {clientName.split(" ")[0]}! 🐾</h1>
          <p className="text-slate-600">Preparamos o cardápio do seu pet. Confira abaixo e nos diga se está tudo certo.</p>
        </div>

        {restrictionsInfo.length > 0 && (
          <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Considerações: {restrictionsInfo.join(" · ")}</div>
        )}

        {menu.status === "APROVADO" && (
          <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 space-y-1">
            <div>✅ Cardápio aprovado! Plano: <strong>{planLabel(menu.planType)}</strong> · <strong>{menu.quantity} porções</strong>.</div>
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
        )}
        {menu.status === "REPROVADO" && (
          <div className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">Cardápio recusado. Nossa equipe entrará em contato.</div>
        )}

        {/* Resumo da escolha + receitas (só quando já aprovado/reprovado; no
            modo editável o cliente escolhe plano e quantidades no bloco abaixo) */}
        {!editable && (
          <>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm flex flex-wrap justify-between gap-2">
              <div><span className="text-slate-500 block text-xs">Plano</span><strong>{planLabel(menu.planType)}</strong></div>
              <div><span className="text-slate-500 block text-xs">Porções</span><strong>{menu.quantity}</strong></div>
              <div className="text-right"><span className="text-slate-500 block text-xs">Valor total</span><strong>{formatBRL(menu.totalPrice)}</strong></div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <h2 className="font-semibold mb-3">🍲 {recipeIdx.length > 1 ? "Receitas (opções)" : "Receita"} <span className="text-slate-400 font-normal text-sm">(por porção)</span></h2>
              {recipeIdx.length === 0 ? (
                <p className="text-sm text-slate-500">Receita em preparação.</p>
              ) : (
                <div className="space-y-4">
                  {recipeIdx.map((idx, pos) => {
                    const its = itemsOf(idx);
                    const groups = MACRO_GROUPS.filter((g) => its.some((r) => r.group === g.value));
                    const totalGrams = its.reduce((s, r) => s + r.grams, 0);
                    return (
                      <div key={idx} className={recipeIdx.length > 1 ? "rounded-xl border border-slate-200 p-3" : ""}>
                        {recipeIdx.length > 1 && <p className="font-semibold text-sm mb-2">Receita {pos + 1} · {qtyOf(idx)} porções</p>}
                        <div className="space-y-3">
                          {groups.map((g) => (
                            <div key={g.value}>
                              <p className="text-xs uppercase tracking-wide text-slate-400 mb-1">{macroGroupLabel(g.value)}</p>
                              <ul className="space-y-0.5">
                                {its.filter((r) => r.group === g.value).map((r, i) => (
                                  <li key={i} className="flex justify-between text-sm">
                                    <span className="font-medium">{r.name}</span>
                                    <span className="text-slate-500">{fmtAmount(r.grams, r.unit)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                          <div className="flex justify-between text-sm border-t border-slate-100 pt-2 font-semibold">
                            <span>Gramatura total por porção</span>
                            <span>{fmtAmount(totalGrams, "KG")}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
          {menu.nutritionist && (
            <div className="flex justify-between pb-2 mb-2 border-b border-slate-100">
              <span className="text-slate-500">Veterinário</span>
              <span className="font-medium">{menu.nutritionist.name}{menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Data de entrega</span>
            <span className="font-medium">{menu.deliveryDate ? menu.deliveryDate.toLocaleDateString("pt-BR") : "a combinar"}</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">A data de entrega é definida pela Chef Barthô.</p>
          <div className="mt-3 rounded-xl border-2 border-orange bg-butter/40 p-3 text-center">
            <span className="block text-[11px] uppercase tracking-wide text-orange-2 font-bold mb-0.5">⏰ Importante</span>
            <strong className="text-bordo">Para manter esta data de entrega, o pagamento do sinal e a confirmação devem ser efetuados em até 24 horas.</strong>
          </div>
        </div>

        {editable && (
          <ClientApprovalChef
            token={token}
            recipes={recipesForClient}
            plans={plans}
            initialPlan={menu.planType}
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
