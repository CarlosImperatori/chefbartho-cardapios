import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  MACRO_GROUPS,
  macroGroupLabel,
  unitInfo,
  COMMERCIAL_TERMS,
  PIX_DISCOUNT_PCT,
  planLabel,
} from "@/lib/constants";
import { formatBRL, round2, mealPrice, effectiveFactor } from "@/lib/pricing";
import { notFound } from "next/navigation";
import Link from "next/link";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";

// Ficha do cardápio (Chef Barthô) para impressão/PDF.
//   sem ?valores -> ficha de PRODUÇÃO (sem valores)
//   ?valores=1   -> versão COM valores (para o cliente)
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
          preparation: { include: { ingredients: { include: { ingredient: true } } } },
        },
      },
    },
  });
  if (!menu) notFound();

  const fmtAmount = (grams: number, unit: string) => {
    const u = unitInfo(unit).recipe;
    const n = Number.isInteger(grams) ? String(grams) : grams.toFixed(1).replace(".", ",");
    return u === "un" ? `${n} un` : `${n}${u}`;
  };
  const fmtDate = (d: Date | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

  // Receita = ingredientes (itens) agrupados por grupo macro.
  const recipe = menu.items.map((it) => {
    const ing = it.preparation.ingredients[0]?.ingredient;
    return {
      group: ing?.group ?? it.preparation.group,
      name: ing?.name ?? it.preparation.name,
      grams: it.grams,
      unit: ing?.unit ?? "KG",
      cost: it.costPerMeal,
    };
  });
  const groupsPresent = MACRO_GROUPS.filter((g) => recipe.some((r) => r.group === g.value));
  const totalGrams = recipe.reduce((s, r) => s + r.grams, 0);

  const sumCost = recipe.reduce((s, r) => s + r.cost, 0);
  const pricePerPortion = mealPrice(
    sumCost,
    menu.fixedExpense,
    effectiveFactor(menu.priceFactor, menu.increasePct),
  );

  // Total (já com desconto do plano embutido no totalPrice).
  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  const aprovadaBruto = menu.totalPrice;
  const aprovadaDesc = round2((aprovadaBruto * neg) / 100);
  const aprovadaTotal = round2(aprovadaBruto - aprovadaDesc);

  const restrictionsInfo = [
    menu.client.celiac && "Sem glúten",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions.trim() && `Restrições: ${menu.client.restrictions.trim()}`,
  ].filter(Boolean) as string[];

  return (
    <div className="min-h-screen bg-white text-slate-900 p-6 print:p-0">
      <div className="max-w-4xl mx-auto mb-4 flex items-center justify-between print:hidden">
        <Link href={`/cardapios/${menu.id}`} className="text-sm text-slate-600 hover:underline">← Voltar ao cardápio</Link>
        <PrintButton />
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/chef-bartho-logo.png" alt="Chef Barthô" className="h-14 w-auto" />
            <div>
              <h1 className="text-xl lowercase text-green">{comValores ? "Cardápio · Valores" : "Ficha de Produção"}</h1>
              <p className="eyebrow text-sage">chef barthô pet foods</p>
            </div>
          </div>
          <div className="text-right text-sm">
            <p><strong>Entrega:</strong> {fmtDate(menu.deliveryDate)}</p>
            <p><strong>Plano:</strong> {planLabel(menu.planType)} · {menu.quantity} porções</p>
            {menu.nutritionist && (
              <p><strong>Veterinário:</strong> {menu.nutritionist.name}{menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}</p>
            )}
          </div>
        </div>

        {comValores && (
          <div className="mb-5 border-2 border-orange rounded-lg bg-butter/40 p-3 text-center print:border-orange">
            <span className="block text-[11px] uppercase tracking-wide text-orange-2 font-bold mb-0.5">⏰ Importante — prazo para manter a data de entrega</span>
            <strong className="text-[15px] text-bordo">Para manter esta data de entrega, o pagamento do sinal e a confirmação devem ser efetuados em até 24 horas.</strong>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 mb-5 text-sm">
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Cliente</span>
            <strong>{menu.clientNameOverride.trim() || menu.client.name}</strong>
          </div>
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Plano</span>
            <strong>{planLabel(menu.planType)}</strong>
          </div>
          <div className="border border-slate-300 rounded p-2">
            <span className="block text-[11px] uppercase text-slate-500">Porções</span>
            <strong>{menu.quantity}</strong>
          </div>
        </div>

        {restrictionsInfo.length > 0 && (
          <div className="mb-5 border-2 border-slate-800 rounded p-3 text-sm print:border-slate-900">
            <span className="block text-[11px] uppercase text-slate-600 font-semibold mb-0.5">⚠️ Observações / Restrições</span>
            <strong className="text-[15px]">{restrictionsInfo.join(" · ")}</strong>
          </div>
        )}

        {!comValores && menu.internalNote.trim() && (
          <div className="mb-5 border-2 border-slate-800 rounded p-3 text-sm print:border-slate-900">
            <span className="block text-[11px] uppercase text-slate-600 font-semibold mb-0.5">📝 Observação interna</span>
            <span className="whitespace-pre-wrap">{menu.internalNote.trim()}</span>
          </div>
        )}

        {/* Receita (ingredientes por grupo) */}
        <div className="mb-5">
          <h2 className="font-semibold mb-2">Receita <span className="text-slate-400 font-normal">(por porção)</span></h2>
          {recipe.length === 0 ? (
            <p className="text-sm text-slate-500">Receita ainda não montada.</p>
          ) : (
            <table className="w-full text-sm border border-slate-400 border-collapse">
              <thead>
                <tr>
                  <th className="border border-slate-400 px-2 py-1 text-left bg-slate-100 w-40">Grupo</th>
                  <th className="border border-slate-400 px-2 py-1 text-left bg-slate-100">Ingrediente</th>
                  <th className="border border-slate-400 px-2 py-1 text-right bg-slate-100 w-28">Gramatura</th>
                </tr>
              </thead>
              <tbody>
                {groupsPresent.map((g) =>
                  recipe
                    .filter((r) => r.group === g.value)
                    .map((r, i) => (
                      <tr key={`${g.value}-${i}`}>
                        <td className="border border-slate-400 px-2 py-1 align-top">{macroGroupLabel(g.value)}</td>
                        <td className="border border-slate-400 px-2 py-1 font-medium">{r.name}</td>
                        <td className="border border-slate-400 px-2 py-1 text-right">{fmtAmount(r.grams, r.unit)}</td>
                      </tr>
                    )),
                )}
                <tr>
                  <td className="border border-slate-400 px-2 py-1 font-semibold bg-slate-50" colSpan={2}>Gramatura total por porção</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-semibold bg-slate-50">{fmtAmount(totalGrams, "KG")}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        {comValores && (
          <div className="mb-5 border border-slate-400 rounded p-3 text-sm max-w-sm bg-slate-50">
            <div className="text-[11px] uppercase text-slate-500 mb-1">Valores — {planLabel(menu.planType)} · {menu.quantity} porções</div>
            <div className="flex justify-between"><span className="text-slate-500">Valor por porção</span><span>{formatBRL(pricePerPortion)}</span></div>
            {neg > 0 ? (
              <>
                <div className="flex justify-between"><span className="text-slate-500">Valor sem desconto</span><span>{formatBRL(aprovadaBruto)}</span></div>
                <div className="flex justify-between text-emerald-700"><span>Desconto ({neg}%)</span><span>- {formatBRL(aprovadaDesc)}</span></div>
                <div className="flex justify-between font-bold border-t border-slate-200 mt-1 pt-1"><span>Total com desconto</span><span>{formatBRL(aprovadaTotal)}</span></div>
                <p className="text-[11px] text-slate-500 mt-1">Desconto válido para Crédito, VA ou VR. No PIX, {PIX_DISCOUNT_PCT}% à vista.</p>
              </>
            ) : (
              <div className="flex justify-between font-bold border-t border-slate-200 mt-1 pt-1"><span>Total</span><span>{formatBRL(aprovadaBruto)}</span></div>
            )}
          </div>
        )}

        <p className="text-xs text-slate-500 mt-6 print:mt-10">
          {planLabel(menu.planType)} · {menu.quantity} porções · Entrega {fmtDate(menu.deliveryDate)}
        </p>
        <div className="mt-4 border-t border-slate-300 pt-3 text-[11px] text-slate-600">{COMMERCIAL_TERMS}</div>
      </div>
    </div>
  );
}
