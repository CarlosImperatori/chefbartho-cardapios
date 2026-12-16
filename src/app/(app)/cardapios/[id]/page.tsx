import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, Button } from "@/components/ui";
import {
  MACRO_GROUPS,
  macroGroupLabel,
  menuStatusLabel,
  PIX_DISCOUNT_PCT,
  PLANS,
  planLabel,
  planPortions,
} from "@/lib/constants";
import { formatBRL, mealPrice, effectiveFactor, round2 } from "@/lib/pricing";
import { parseSlotQuantities, slotKey } from "@/lib/slots";
import { getPlanDiscounts } from "@/lib/settings";
import {
  setStatus,
  setDeliveryDate,
  ensurePublicLink,
  setEditLock,
  reopenForCorrection,
  reopenRejected,
  removeMenuItem,
  repeatMenu,
  setMenuIncrease,
  setMenuNutritionist,
  addIngredient,
  removeRecipeAction,
  setPlan,
} from "../actions";
import ClientNameEditor from "./ClientNameEditor";
import InternalNote from "./InternalNote";
import DiscountCard from "./DiscountCard";
import PaymentForm from "./PaymentForm";
import CopyLink from "./CopyLink";
import SendLinkButtons from "./SendLinkButtons";
import WhatsAppSender from "./WhatsAppSender";
import RecipeGramsInput from "./RecipeGramsInput";
import RecipeQtyInput from "./RecipeQtyInput";
import { isWabaConfigured, isChatproConfigured } from "@/lib/notify";
import { notFound } from "next/navigation";
import Link from "next/link";

function toInputDate(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

export default async function CardapioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireArea("cardapios");
  const { id } = await params;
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
      payment: true,
    },
  });
  if (!menu) notFound();

  if (!menu.clientActionSeen) {
    await prisma.menu.update({ where: { id: menu.id }, data: { clientActionSeen: true } });
  }

  const [planDiscounts, allIngredients, nutritionists] = await Promise.all([
    getPlanDiscounts(),
    prisma.ingredient.findMany({
      where: { active: true },
      select: { id: true, name: true, group: true },
      orderBy: { name: "asc" },
    }),
    prisma.nutritionist.findMany({
      where: { OR: [{ active: true }, { id: menu.nutritionistId ?? "" }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true, crn: true },
    }),
  ]);

  // Itens = ingredientes, com a receita a que pertencem (dayOfWeek).
  const allItems = menu.items.map((it) => {
    const ing = it.preparation.ingredients[0]?.ingredient;
    return {
      itemId: it.id,
      recipeIndex: it.dayOfWeek,
      group: ing?.group ?? it.preparation.group,
      ingredientId: ing?.id ?? "",
      name: ing?.name ?? it.preparation.name,
      grams: it.grams,
      cost: it.costPerMeal,
    };
  });

  const locked = menu.status === "APROVADO" && !menu.editUnlocked;
  const isAdmin = user.role === "ADMIN";
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);

  // Receitas (opções que o pet reveza): blocos por recipeIndex.
  const existingIdx = [...new Set(allItems.map((r) => r.recipeIndex))].sort((a, b) => a - b);
  const nextIdx = existingIdx.length ? Math.max(...existingIdx) + 1 : 0;
  // Blocos a exibir: receitas existentes + um bloco "nova receita" (quando já há ao menos uma).
  const recipeBlocks: { index: number; isNew: boolean; pos: number }[] = existingIdx.length
    ? [...existingIdx.map((index, i) => ({ index, isNew: false, pos: i + 1 })), { index: nextIdx, isNew: true, pos: existingIdx.length + 1 }]
    : [{ index: 0, isNew: true, pos: 1 }];
  const itemsOf = (idx: number) => allItems.filter((r) => r.recipeIndex === idx);

  // Quantidade de porções de cada receita (slotQuantities; padrão = porções do plano).
  const slotMap = parseSlotQuantities(menu.slotQuantities);
  const qtyOf = (idx: number) => {
    const v = slotMap[slotKey(idx, "ALMOCO")];
    return v != null && v >= 0 ? Math.floor(v) : planPortions(menu.planType);
  };
  const pricePortionOf = (idx: number) =>
    mealPrice(itemsOf(idx).reduce((a, r) => a + r.cost, 0), menu.fixedExpense, effFator);

  // Total = Σ (preço da receita × qtd da receita) × (1 − desconto do plano).
  const planPct = planDiscounts[menu.planType] ?? 0;
  const subtotal = round2(existingIdx.reduce((s, idx) => s + pricePortionOf(idx) * qtyOf(idx), 0));
  const totalPortions = existingIdx.reduce((s, idx) => s + qtyOf(idx), 0);
  const planDiscountValue = round2(subtotal - menu.totalPrice);

  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  const netTotal = menu.totalPrice * (1 - neg / 100);

  const clientName = menu.clientNameOverride.trim() || menu.client.name;
  const nameOverridden = clientName !== menu.client.name;

  const [wabaOk, chatproOk] = await Promise.all([isWabaConfigured(), isChatproConfigured()]);
  const appUrl = process.env.APP_URL ?? "";
  const linkAprovacao = menu.publicToken ? `${appUrl}/aprovar/${menu.publicToken}` : "";
  const primeiroNome = menu.client.name.split(" ")[0];
  const msgWhatsappPadrao =
    `Olá, ${primeiroNome}! 🐾 O cardápio do seu pet na *Chef Barthô* está pronto. ` +
    `Confira e aprove pelo link: ${linkAprovacao}`;

  const restrictionsInfo = [
    menu.client.celiac && "Sem glúten",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions && `Restrições: ${menu.client.restrictions}`,
  ].filter(Boolean) as string[];

  return (
    <div>
      <PageHeader
        title={`Cardápio · ${clientName}`}
        description={`${planLabel(menu.planType)} · ${menu.quantity} porções`}
        action={
          <div className="flex items-center gap-2">
            <Badge
              color={
                menu.status === "APROVADO"
                  ? "sky"
                  : menu.status === "REPROVADO"
                    ? "red"
                    : menu.status === "ENVIADO"
                      ? "blue"
                      : menu.status === "VISUALIZADO"
                        ? "amber"
                        : "slate"
              }
            >
              {menuStatusLabel(menu.status)}
            </Badge>
            {menu.changeRequests > 0 && (
              <Badge color="amber">🔁 {menu.changeRequests} alteração(ões)</Badge>
            )}
            <a href={`/ficha/${menu.id}?valores=1`} target="_blank" rel="noreferrer" className="text-sm font-medium text-emerald-700 hover:underline">🖨 PDF valores</a>
            <a href={`/ficha/${menu.id}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-emerald-700 hover:underline">🖨 PDF produção</a>
            <Link href={`/clientes/${menu.clientId}`} className="text-sm text-emerald-600">Ver cliente</Link>
          </div>
        }
      />

      <ClientNameEditor
        menuId={menu.id}
        displayName={clientName}
        baseName={menu.client.name}
        overridden={nameOverridden}
        disabled={locked}
      />

      {locked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-bordo bg-butter/40 border border-butter px-4 py-3">
          <span>🔒 <strong>Cardápio aprovado</strong> — bloqueado para edição. {isAdmin ? "Como administrador, você pode liberar." : "Peça a um administrador para liberar."}</span>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <form action={setEditLock}><input type="hidden" name="menuId" value={menu.id} /><input type="hidden" name="unlock" value="1" /><Button type="submit" variant="secondary">🔓 Liberar edição</Button></form>
              <form action={reopenForCorrection}><input type="hidden" name="menuId" value={menu.id} /><Button type="submit">✏️ Corrigir e reabrir</Button></form>
            </div>
          )}
        </div>
      )}
      {menu.status === "REPROVADO" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800 bg-red-50 border border-red-200 px-4 py-3">
          <span>❌ <strong>Cardápio reprovado pelo cliente.</strong>{menu.clientNote && <> Motivo: <span className="italic">“{menu.clientNote}”</span>.</>} Reabra para corrigir e reenviar.</span>
          <form action={reopenRejected}><input type="hidden" name="menuId" value={menu.id} /><Button type="submit">✏️ Reabrir para correção</Button></form>
        </div>
      )}
      {restrictionsInfo.length > 0 && (
        <div className="mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">⚠️ {restrictionsInfo.join(" · ")}</div>
      )}

      {/* Observação interna */}
      <Card className="p-5 mb-4">
        <h2 className="font-semibold mb-1">Observação interna</h2>
        <p className="text-sm text-slate-500 mb-3">Anotação para a equipe. Aparece na ficha de produção (PDF sem valores) — não vai para o cliente.</p>
        <InternalNote menuId={menu.id} initial={menu.internalNote} />
      </Card>

      {/* Plano */}
      <Card className="p-5 mb-4">
        <h2 className="font-semibold mb-3">Plano</h2>
        <div className="flex flex-wrap gap-2">
          {PLANS.map((p) => (
            <form key={p.value} action={setPlan} className="inline">
              <input type="hidden" name="menuId" value={menu.id} />
              <input type="hidden" name="planType" value={p.value} />
              <button
                type="submit"
                disabled={locked}
                className={`rounded-lg border px-3 py-2 text-sm transition disabled:opacity-50 ${menu.planType === p.value ? "border-emerald-500 bg-emerald-50 font-semibold" : "border-slate-300 hover:bg-slate-50"}`}
              >
                {p.label}
                <span className="block text-[11px] text-slate-500">{planDiscounts[p.value] ?? 0}% desc.</span>
              </button>
            </form>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-2">A quantidade de porções é definida em cada receita abaixo. O total soma as receitas.</p>
      </Card>

      {/* Receitas (uma ou mais opções que o pet reveza) */}
      <Card className="p-5 mb-4">
        <h2 className="font-semibold mb-1">Receitas (por porção)</h2>
        <p className="text-sm text-slate-500 mb-4">
          Monte uma ou mais receitas (opções que o pet reveza). Cada receita tem sua quantidade de
          porções; o <strong>valor total soma</strong> todas as receitas.
        </p>

        <div className="space-y-5">
          {recipeBlocks.map((block) => {
            const items = itemsOf(block.index);
            const usedIds = new Set(items.map((r) => r.ingredientId));
            const totalGrams = items.reduce((s, r) => s + r.grams, 0);
            const recipeCost = items.reduce((s, r) => s + r.cost, 0);
            return (
              <div key={block.index} className={`rounded-xl border p-4 ${block.isNew ? "border-dashed border-slate-300 bg-slate-50" : "border-slate-200"}`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">{block.isNew ? "➕ Nova receita" : `Receita ${block.pos}`}</h3>
                  {!block.isNew && !locked && (
                    <form action={removeRecipeAction} className="inline">
                      <input type="hidden" name="menuId" value={menu.id} />
                      <input type="hidden" name="recipeIndex" value={block.index} />
                      <button type="submit" className="text-xs text-red-600 hover:underline">✕ Remover receita</button>
                    </form>
                  )}
                </div>
                {block.isNew && (
                  <p className="text-xs text-slate-500 mb-3">Adicione um ingrediente abaixo para criar outra opção de receita.</p>
                )}
                <div className="space-y-3">
                  {MACRO_GROUPS.map((g) => {
                    const gi = items.filter((r) => r.group === g.value);
                    const available = allIngredients.filter((i) => i.group === g.value && !usedIds.has(i.id));
                    return (
                      <div key={g.value} className="border border-slate-200 rounded-lg p-3 bg-white">
                        <h4 className="font-medium text-sm mb-2">{macroGroupLabel(g.value)}</h4>
                        {gi.length > 0 && (
                          <ul className="space-y-2 mb-2">
                            {gi.map((r) => (
                              <li key={r.itemId} className="flex flex-wrap items-center gap-3 text-sm">
                                <span className="font-medium min-w-[160px]">{r.name}</span>
                                <RecipeGramsInput menuId={menu.id} itemId={r.itemId} grams={r.grams} disabled={locked} />
                                <span className="text-slate-500">{formatBRL(r.cost)}/porção</span>
                                {!locked && (
                                  <form action={removeMenuItem} className="inline">
                                    <input type="hidden" name="menuId" value={menu.id} />
                                    <input type="hidden" name="itemId" value={r.itemId} />
                                    <button type="submit" title="Remover" className="text-red-500 hover:text-red-700">🗑</button>
                                  </form>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        {!locked && available.length > 0 && (
                          <form action={addIngredient} className="flex flex-wrap items-center gap-2">
                            <input type="hidden" name="menuId" value={menu.id} />
                            <input type="hidden" name="recipeIndex" value={block.index} />
                            <select name="ingredientId" defaultValue="" required className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white">
                              <option value="" disabled>Escolher ingrediente…</option>
                              {available.map((i) => (
                                <option key={i.id} value={i.id}>{i.name}</option>
                              ))}
                            </select>
                            <input name="grams" type="number" min={1} defaultValue={100} className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" title="Gramatura por porção" />
                            <span className="text-xs text-slate-400">g</span>
                            <button type="submit" className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-medium hover:bg-emerald-700">+ Adicionar</button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
                {items.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-slate-600">
                      Gramatura total por porção: <strong>{totalGrams.toLocaleString("pt-BR")} g</strong> · Valor: <strong>{formatBRL(pricePortionOf(block.index))}/porção</strong>
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Quantidade (porções):</span>
                      <RecipeQtyInput menuId={menu.id} recipeIndex={block.index} quantity={qtyOf(block.index)} disabled={locked} />
                      <span className="text-sm text-slate-500">= {formatBRL(round2(pricePortionOf(block.index) * qtyOf(block.index)))}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Resumo de preço */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Resumo</h3>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Despesa fixa / porção</dt><dd>{formatBRL(menu.fixedExpense)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Fator de precificação</dt><dd>{menu.priceFactor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</dd></div>
            {menu.increasePct > 0 && (
              <div className="flex justify-between text-slate-500"><dt>Aumento interno (oculto p/ cliente)</dt><dd>+ {menu.increasePct.toLocaleString("pt-BR")}%</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-slate-500">Custo total (insumos + despesa)</dt><dd>{formatBRL(menu.totalCost)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Plano</dt><dd>{planLabel(menu.planType)} ({planPct}% desc.)</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Total de porções</dt><dd>{totalPortions}</dd></div>
            {planPct > 0 && (
              <>
                <div className="flex justify-between"><dt className="text-slate-500">Subtotal (soma das receitas)</dt><dd>{formatBRL(subtotal)}</dd></div>
                <div className="flex justify-between text-amber-700"><dt>Desconto do plano ({planPct}%)</dt><dd>- {formatBRL(planDiscountValue)}</dd></div>
              </>
            )}
            <div className={`flex justify-between ${neg > 0 ? "" : "border-t border-slate-100 pt-1.5 font-semibold"}`}>
              <dt className={neg > 0 ? "text-slate-500" : ""}>{neg > 0 ? `Valor sem desconto (${totalPortions})` : `Total a cobrar (${totalPortions} porções)`}</dt>
              <dd className={neg > 0 ? "" : "text-emerald-700"}>{formatBRL(menu.totalPrice)}</dd>
            </div>
            {neg > 0 && (
              <>
                <div className="flex justify-between text-amber-700"><dt>Desconto negociado ({neg}%)</dt><dd>- {formatBRL(menu.totalPrice - netTotal)}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold"><dt>Total com desconto</dt><dd className="text-emerald-700">{formatBRL(netTotal)}</dd></div>
              </>
            )}
          </dl>

          {/* Aumento interno */}
          <div className="mt-4 pt-3 border-t border-slate-100">
            <form action={setMenuIncrease} className="flex items-end gap-2">
              <input type="hidden" name="menuId" value={menu.id} />
              <div className="flex-1">
                <label className="block text-xs font-medium mb-1">Aumento interno (%)</label>
                <input name="increasePct" inputMode="decimal" defaultValue={menu.increasePct ? String(menu.increasePct) : ""} placeholder="0" disabled={locked} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50" />
              </div>
              <Button type="submit" variant="secondary" disabled={locked}>Aplicar</Button>
            </form>
            <p className="text-[11px] text-slate-500 mt-1">Embutido no valor, <strong>não aparece para o cliente</strong>.</p>
          </div>
        </Card>

        {/* Data de entrega + veterinário */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Data de entrega</h3>
          <form action={setDeliveryDate} className="flex items-end gap-2">
            <input type="hidden" name="menuId" value={menu.id} />
            <fieldset disabled={locked} className="contents">
              <input type="date" name="deliveryDate" defaultValue={toInputDate(menu.deliveryDate)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <Button type="submit" variant="secondary">Salvar</Button>
            </fieldset>
          </form>

          <div className="mt-4 pt-4 border-t border-slate-100">
            <h3 className="font-semibold mb-2 text-sm">Veterinário</h3>
            <form action={setMenuNutritionist} className="flex items-end gap-2">
              <input type="hidden" name="menuId" value={menu.id} />
              <fieldset disabled={locked} className="contents">
                <select name="nutritionistId" defaultValue={menu.nutritionistId ?? ""} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  <option value="">— Sem veterinário —</option>
                  {nutritionists.map((n) => (
                    <option key={n.id} value={n.id}>{n.name}{n.crn ? ` (${n.crn})` : ""}</option>
                  ))}
                </select>
                <Button type="submit" variant="secondary">Salvar</Button>
              </fieldset>
            </form>
            {menu.nutritionist && (
              <p className="text-xs text-slate-400 mt-2">Vinculado: <strong>{menu.nutritionist.name}</strong>{menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}.</p>
            )}
          </div>
        </Card>

        {/* Ações */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Ações</h3>
          <fieldset disabled={locked} className="space-y-2 disabled:opacity-60">
            <form action={setStatus}><input type="hidden" name="menuId" value={menu.id} /><input type="hidden" name="status" value="APROVADO" /><Button type="submit" className="w-full">✓ Aprovar cardápio</Button></form>
            <div className="flex gap-2">
              <form action={setStatus} className="flex-1"><input type="hidden" name="menuId" value={menu.id} /><input type="hidden" name="status" value="ENVIADO" /><Button type="submit" variant="secondary" className="w-full">Marcar enviado</Button></form>
              <form action={setStatus} className="flex-1"><input type="hidden" name="menuId" value={menu.id} /><input type="hidden" name="status" value="REPROVADO" /><Button type="submit" variant="danger" className="w-full">Reprovar</Button></form>
            </div>
          </fieldset>
          <div className="mt-3 pt-3 border-t border-slate-100">
            <form action={repeatMenu}><input type="hidden" name="menuId" value={menu.id} /><Button type="submit" variant="secondary" className="w-full">🔁 Repetir cardápio</Button></form>
          </div>
        </Card>
      </div>

      {/* Link público do cliente */}
      <Card className="p-5 mt-4">
        <h3 className="font-semibold mb-3">Link de aprovação do cliente</h3>
        {menu.clientPaymentMethod && (
          <div className="mb-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            💳 Pagamento escolhido: <strong>{{ PIX: `PIX (${PIX_DISCOUNT_PCT}% desc.)`, CREDITO: "Cartão de crédito", VR: "Vale-refeição", VA: "Vale-alimentação" }[menu.clientPaymentMethod] ?? menu.clientPaymentMethod}</strong>
          </div>
        )}
        {menu.paymentReceipt && (
          <div className="mb-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <span>🧾 Comprovante enviado pelo cliente.</span>
            <a href={`/api/files/${menu.paymentReceipt}`} target="_blank" rel="noreferrer" className="font-medium text-emerald-700 hover:underline whitespace-nowrap">Ver comprovante</a>
          </div>
        )}
        {menu.publicToken ? (
          <>
            <CopyLink token={menu.publicToken} />
            <div className="mt-3 space-y-2">
              <WhatsAppSender menuId={menu.id} hasPhone={!!menu.client.phone} defaultMessage={msgWhatsappPadrao} officialAvailable={wabaOk} chatproAvailable={chatproOk} />
              <SendLinkButtons menuId={menu.id} hasEmail={!!menu.client.email} />
            </div>
          </>
        ) : (
          <form action={ensurePublicLink}><input type="hidden" name="menuId" value={menu.id} /><Button type="submit" variant="secondary">Gerar link de aprovação</Button></form>
        )}
      </Card>

      {/* Desconto negociado */}
      <Card className="p-5 mt-4">
        <h3 className="font-semibold mb-3">Desconto negociado</h3>
        <DiscountCard menuId={menu.id} userRole={user.role} negotiatedPct={menu.negotiatedPct} requestedPct={menu.discountRequestedPct} locked={locked} />
      </Card>

      {/* Pagamento */}
      <Card className="p-5 mt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Pagamento</h3>
          {menu.client.firstPurchase && <Badge color="blue">1ª compra</Badge>}
        </div>
        {menu.status !== "APROVADO" ? (
          <p className="text-sm text-slate-500">Aprove o cardápio para configurar o pagamento.</p>
        ) : (
          <PaymentForm
            menuId={menu.id}
            subtotal={menu.totalPrice}
            isFirstPurchase={menu.client.firstPurchase}
            negotiatedPct={menu.negotiatedPct}
            initial={menu.payment ? { mainMethod: menu.payment.mainMethod, advanceMethod: menu.payment.advanceMethod, fullPrepaid: menu.payment.fullPrepaid, installments: menu.payment.installments, status: menu.payment.status } : undefined}
          />
        )}
      </Card>
    </div>
  );
}
