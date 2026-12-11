import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, Button } from "@/components/ui";
import {
  WEEK_DAYS,
  MACRO_GROUPS,
  macroGroupLabel,
  menuStatusLabel,
  PIX_DISCOUNT_PCT,
} from "@/lib/constants";
import { formatBRL, mealPrice, effectiveFactor } from "@/lib/pricing";
import { mealsFor, parseMealLabels, mealLabel, menuMealTypeLabel } from "@/lib/menu";
import { regenerate, refazerCardapio, setStatus, setDeliveryDate, ensurePublicLink, updateSourceText, setGroupGrams, setEditLock, reopenForCorrection, reopenRejected, addMenuItem, addGroup, removeMenuItem, excludeDay, addDay, addMeal, repeatMenu, setMenuIncrease, setMenuNutritionist } from "../actions";
import MealTitle from "./MealTitle";
import ClientNameEditor from "./ClientNameEditor";
import InternalNote from "./InternalNote";
import { parseExcludedByMeal, parseGramsByGroupByMeal } from "../_engine";
import RegenerateButton from "./RegenerateButton";
import ItemGramsInput from "./ItemGramsInput";
import PaymentForm from "./PaymentForm";
import DiscountCard from "./DiscountCard";
import SlotQtyInput from "./SlotQtyInput";
import { computeSlotPricing, parseSlotQuantities, slotKey } from "@/lib/slots";
import CopyLink from "./CopyLink";
import SendLinkButtons from "./SendLinkButtons";
import WhatsAppSender from "./WhatsAppSender";
import { isWabaConfigured, isChatproConfigured } from "@/lib/notify";
import SourceUpload from "./SourceUpload";
import GenerateFromSourceButton from "./GenerateFromSourceButton";
import MenuItemSelect from "./MenuItemSelect";
import QuantitySelect from "./QuantitySelect";
import { notFound } from "next/navigation";
import Link from "next/link";

function toInputDate(d: Date | null): string {
  if (!d) return "";
  return d.toISOString().slice(0, 10);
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

  // Nutricionistas ativos (mais o já vinculado, mesmo se inativo) para o seletor.
  const nutritionists = await prisma.nutritionist.findMany({
    where: { OR: [{ active: true }, { id: menu.nutritionistId ?? "" }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true, crn: true },
  });

  // Ao abrir, marca o alerta de ação do cliente como visto.
  if (!menu.clientActionSeen) {
    await prisma.menu.update({
      where: { id: menu.id },
      data: { clientActionSeen: true },
    });
  }

  const meals = mealsFor(menu.mealType);
  const mealLabels = parseMealLabels(menu.mealLabels);

  // Preparações ativas por grupo (para trocar o prato na grade).
  const allPreps = await prisma.preparation.findMany({
    where: { active: true },
    select: { id: true, name: true, group: true },
    orderBy: { name: "asc" },
  });
  const prepsByGroup: Record<string, { id: string; name: string }[]> = {};
  for (const p of allPreps) (prepsByGroup[p.group] ??= []).push({ id: p.id, name: p.name });

  // lookup[meal][group][day] = lista de itens (pode ter mais de um por célula)
  type Cell = { itemId: string; prepId: string; grams: number };
  const lookup: Record<string, Record<string, Record<number, Cell[]>>> = {};
  // Total de gramatura por dia (soma da gramatura de cada receita do dia).
  const gramsByDay: Record<string, Record<number, number>> = {};
  for (const it of menu.items) {
    const prepTotal = it.preparation.ingredients.reduce((s, pi) => s + pi.grams, 0);
    const effGrams = it.grams > 0 ? it.grams : prepTotal;
    lookup[it.mealType] ??= {};
    lookup[it.mealType][it.preparation.group] ??= {};
    (lookup[it.mealType][it.preparation.group][it.dayOfWeek] ??= []).push({
      itemId: it.id,
      prepId: it.preparationId,
      grams: effGrams,
    });
    gramsByDay[it.mealType] ??= {};
    gramsByDay[it.mealType][it.dayOfWeek] =
      (gramsByDay[it.mealType][it.dayOfWeek] ?? 0) + effGrams;
  }
  const fmtGrams = (g: number) =>
    Number.isInteger(g) ? String(g) : g.toFixed(1).replace(".", ",");

  // Fator efetivo com o aumento interno embutido (não aparece ao cliente).
  const effFator = effectiveFactor(menu.priceFactor, menu.increasePct);

  // Valor de cada refeição (marmita) por dia:
  //   (soma dos insumos dos pratos do dia + despesa fixa) ÷ fator de precificação.
  const costByDay: Record<string, Record<number, number>> = {};
  for (const it of menu.items) {
    costByDay[it.mealType] ??= {};
    costByDay[it.mealType][it.dayOfWeek] =
      (costByDay[it.mealType][it.dayOfWeek] ?? 0) + it.costPerMeal;
  }
  const priceByDay: Record<string, Record<number, number>> = {};
  for (const meal of Object.keys(costByDay)) {
    priceByDay[meal] = {};
    for (const day of Object.keys(costByDay[meal])) {
      priceByDay[meal][Number(day)] = mealPrice(
        costByDay[meal][Number(day)],
        menu.fixedExpense,
        effFator,
      );
    }
  }

  const groupsPresent = MACRO_GROUPS.filter((g) =>
    menu.items.some((it) => it.preparation.group === g.value),
  );
  // Grupos macro sem nenhum prato no cardápio (cardápio incompleto).
  const groupsMissing = MACRO_GROUPS.filter(
    (g) => !groupsPresent.some((p) => p.value === g.value),
  );
  // Grupos que têm preparação ativa cadastrada — podem ser readicionados de volta.
  const activePrepGroups = new Set(
    (
      await prisma.preparation.findMany({
        where: { active: true },
        select: { group: true },
        distinct: ["group"],
      })
    ).map((p) => p.group),
  );

  // Dias da semana ativos POR refeição (excluir/voltar dia é por refeição:
  // tirar a segunda do almoço não tira do jantar).
  const excludedByMeal = parseExcludedByMeal(menu.excludedDays);
  const exclFor = (meal: string) =>
    meal === "JANTAR" ? excludedByMeal.JANTAR : excludedByMeal.ALMOCO;
  const daysWithItemsByMeal: Record<string, Set<number>> = {};
  for (const it of menu.items) {
    (daysWithItemsByMeal[it.mealType] ??= new Set()).add(it.dayOfWeek);
  }
  const visibleDaysFor = (meal: string) =>
    WEEK_DAYS.filter((d) => !exclFor(meal).includes(d.value));
  const excludedLabelsFor = (meal: string) =>
    WEEK_DAYS.filter((d) => exclFor(meal).includes(d.value));
  // Dias vazios (sem pratos e não excluídos) que podem ser adicionados via seletor.
  const addableDaysFor = (meal: string) =>
    WEEK_DAYS.filter(
      (d) =>
        !exclFor(meal).includes(d.value) &&
        !(daysWithItemsByMeal[meal] ?? new Set()).has(d.value),
    );

  // Valor efetivo por refeição na quantidade escolhida (já com desconto de volume).
  const avgUnitPrice = menu.quantity ? menu.totalPrice / menu.quantity : 0;

  // Desconto negociado autorizado: detalhado no total (sem desconto, % e valor,
  // total com desconto). Vale para Crédito/VA/VR; no PIX o cliente usa o desconto do PIX.
  const neg = menu.negotiatedPct > 0 ? menu.negotiatedPct : 0;
  const netTotal = menu.totalPrice * (1 - neg / 100);

  // Quantidades por dia/refeição (slot) e valores somados.
  const slotQtyMap = parseSlotQuantities(menu.slotQuantities);
  const slotPricing = computeSlotPricing(
    menu.items,
    slotQtyMap,
    menu.fixedExpense,
    effFator,
    menu.quantity,
  );
  const slotQty = (meal: string, day: number) =>
    Math.round(slotPricing.perSlot.get(slotKey(day, meal))?.qty ?? 0);
  // Preços por marmita de cada dia/refeição, ordenados por (dia, refeição) — para
  // o preview dos botões de quantidade bater com o total gravado ao selecionar.
  const slotUnits = [...slotPricing.perSlot.entries()]
    .sort(([a], [b]) => {
      const [da, ma] = a.split("-");
      const [dbb, mb] = b.split("-");
      return Number(da) - Number(dbb) || ma.localeCompare(mb);
    })
    .map(([, v]) => v.unit);

  // Aprovado = bloqueado para edição; só ADMIN libera.
  const isAdmin = user.role === "ADMIN";
  const locked = menu.status === "APROVADO" && !menu.editUnlocked;

  // Canais de WhatsApp disponíveis + mensagem padrão (link do cardápio).
  const [wabaOk, chatproOk] = await Promise.all([
    isWabaConfigured(),
    isChatproConfigured(),
  ]);
  const appUrl = process.env.APP_URL ?? "";
  const linkAprovacao = menu.publicToken ? `${appUrl}/aprovar/${menu.publicToken}` : "";
  const primeiroNome = menu.client.name.split(" ")[0];
  const msgWhatsappPadrao =
    `Olá, ${primeiroNome}! 🍽️ Seu cardápio da *Chef Barthô* está pronto. ` +
    `Veja, escolha a quantidade e aprove pelo link: ${linkAprovacao}`;

  // Alertas da leitura por IA: pratos/ingredientes não cadastrados.
  let sourceWarnings: { dish: string; group: string; grams: number | null }[] = [];
  try {
    sourceWarnings = JSON.parse(menu.sourceWarnings || "[]");
  } catch {
    sourceWarnings = [];
  }

  // Gramatura da dieta por grupo salva no cardápio, POR refeição (pré-preenche o
  // atalho). Um bloco por refeição — almoço e jantar podem ter pesos diferentes.
  const gramsSavedByMeal = parseGramsByGroupByMeal(menu.gramsByGroup);
  const gramsSavedFor = (meal: string): Record<string, number> =>
    meal === "JANTAR" ? gramsSavedByMeal.JANTAR : gramsSavedByMeal.ALMOCO;

  const restrictionsInfo = [
    menu.client.celiac && "Celíaco (sem glúten)",
    menu.client.lactoseFree && "Sem lactose",
    menu.client.restrictions && `Restrições: ${menu.client.restrictions}`,
  ].filter(Boolean) as string[];

  // Nome exibido nesta dieta: override do cardápio (se houver) ou o do cadastro.
  const clientName = menu.clientNameOverride.trim() || menu.client.name;
  const nameOverridden = clientName !== menu.client.name;

  return (
    <div>
      <PageHeader
        title={`Cardápio · ${clientName}`}
        description={`${menuMealTypeLabel(menu.mealType, mealLabels)} · ${menu.quantity} refeições`}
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
              <Badge color="amber">
                🔁 {menu.changeRequests} alteração(ões){menu.status === "APROVADO" ? " antes de aprovar" : ""}
              </Badge>
            )}
            <a
              href={`/ficha/${menu.id}?valores=1`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-emerald-700 hover:underline"
            >
              🖨 PDF valores
            </a>
            <a
              href={`/ficha/${menu.id}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-emerald-700 hover:underline"
            >
              🖨 PDF produção
            </a>
            <Link href={`/clientes/${menu.clientId}`} className="text-sm text-emerald-600">
              Ver cliente
            </Link>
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

      {/* Bloqueio de edição após aprovação (libera só ADMIN) */}
      {locked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-bordo bg-butter/40 border border-butter px-4 py-3">
          <span>
            🔒 <strong>Cardápio aprovado</strong> — bloqueado para edição.{" "}
            {isAdmin
              ? "Como administrador, você pode liberar."
              : "Peça a um administrador para liberar."}
          </span>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <form action={setEditLock}>
                <input type="hidden" name="menuId" value={menu.id} />
                <input type="hidden" name="unlock" value="1" />
                <Button type="submit" variant="secondary">🔓 Liberar edição</Button>
              </form>
              <form action={reopenForCorrection}>
                <input type="hidden" name="menuId" value={menu.id} />
                <Button type="submit">✏️ Corrigir e reabrir p/ aprovação</Button>
              </form>
            </div>
          )}
        </div>
      )}
      {menu.status === "APROVADO" && menu.editUnlocked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-3">
          <span>🔓 Edição liberada por administrador. Lembre de bloquear ao terminar.</span>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <form action={reopenForCorrection}>
                <input type="hidden" name="menuId" value={menu.id} />
                <Button type="submit">✏️ Corrigir e reabrir p/ aprovação</Button>
              </form>
              <form action={setEditLock}>
                <input type="hidden" name="menuId" value={menu.id} />
                <input type="hidden" name="unlock" value="0" />
                <Button type="submit" variant="secondary">🔒 Bloquear novamente</Button>
              </form>
            </div>
          )}
        </div>
      )}

      {menu.status === "REPROVADO" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800 bg-red-50 border border-red-200 px-4 py-3">
          <span>
            ❌ <strong>Cardápio reprovado pelo cliente.</strong>{" "}
            {menu.clientNote && (
              <>
                Motivo: <span className="italic">“{menu.clientNote}”</span>.{" "}
              </>
            )}
            Reabra para corrigir e reenviar o link ao cliente.
          </span>
          <form action={reopenRejected}>
            <input type="hidden" name="menuId" value={menu.id} />
            <Button type="submit">✏️ Reabrir para correção</Button>
          </form>
        </div>
      )}

      {restrictionsInfo.length > 0 && (
        <div className="mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          ⚠️ {restrictionsInfo.join(" · ")}
        </div>
      )}

      {groupsMissing.length > 0 && (
        <div className="mb-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <p className="font-semibold">⚠️ Cardápio incompleto</p>
          <p className="mt-0.5">
            Nenhuma preparação ativa nestes grupos:{" "}
            <strong>{groupsMissing.map((g) => g.label).join(", ")}</strong>.
            Cada marmita deve ter Proteína, Carboidrato, Legumes e Leguminosos.
          </p>
          <p className="mt-1">
            Cadastre preparações nesses grupos em{" "}
            <Link href="/preparacoes" className="underline font-medium">
              Preparações
            </Link>{" "}
            (uma preparação = um prato que usa ingredientes) e depois clique em{" "}
            <strong>Regenerar</strong>.
          </p>
          {!locked && groupsMissing.some((g) => activePrepGroups.has(g.value)) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-red-900">Adicionar de volta:</span>
              {groupsMissing
                .filter((g) => activePrepGroups.has(g.value))
                .map((g) => (
                  <form key={g.value} action={addGroup} className="inline">
                    <input type="hidden" name="menuId" value={menu.id} />
                    <input type="hidden" name="group" value={g.value} />
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 text-white px-3 py-1 text-xs font-medium hover:bg-emerald-700"
                    >
                      + {g.label}
                    </button>
                  </form>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Observação interna (para a produção) */}
      <Card className="p-5 mb-4">
        <h2 className="font-semibold mb-1">Observação interna</h2>
        <p className="text-sm text-slate-500 mb-3">
          Anotação para a equipe. Aparece na <strong>ficha de produção</strong>{" "}
          (PDF sem valores) — <strong>não</strong> vai para o cliente nem para o
          PDF de valores.
        </p>
        <InternalNote menuId={menu.id} initial={menu.internalNote} />
      </Card>

      {/* Gramatura da dieta por grupo (atalho) */}
      <Card className="p-5 mb-4">
        <h2 className="font-semibold mb-1">Gramatura da dieta (por grupo)</h2>
        <p className="text-sm text-slate-500 mb-3">
          Informe a gramatura de cada grupo conforme a dieta do cliente (PDF/foto/escrito).
          Aplica a todos os pratos do grupo e recalcula o custo. Deixe em branco para manter
          o padrão da preparação. Para um prato específico, ajuste a gramatura na grade abaixo.
          {meals.length > 1 && (
            <>
              {" "}Almoço e jantar têm blocos separados — preencha um ou os dois; só o que for
              preenchido é aplicado.
            </>
          )}
        </p>
        <form action={setGroupGrams} className="space-y-4">
          <input type="hidden" name="menuId" value={menu.id} />
          <fieldset disabled={locked} className="space-y-4">
            {meals.map((meal) => {
              const saved = gramsSavedFor(meal);
              return (
                <div key={meal}>
                  {meals.length > 1 && (
                    <p className="text-sm font-medium mb-2">
                      {meal === "ALMOCO" ? "🍽️" : "🌙"} {mealLabel(meal, mealLabels)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-end gap-3">
                    {MACRO_GROUPS.map((g) => (
                      <div key={g.value}>
                        <label className="block text-xs font-medium mb-1">{g.label} (g)</label>
                        <input
                          name={`grams_${meal}_${g.value}`}
                          inputMode="decimal"
                          defaultValue={saved[g.value] ? String(saved[g.value]) : ""}
                          placeholder="—"
                          className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            <Button type="submit">Aplicar gramatura</Button>
          </fieldset>
        </form>
      </Card>

      {/* Adicionar a outra refeição (quando só almoço ou só jantar) */}
      {!locked && menu.mealType !== "AMBOS" && (
        <Card className="p-4 mb-4 border-emerald-200 bg-emerald-50">
          <form action={addMeal} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="menuId" value={menu.id} />
            <input
              type="hidden"
              name="meal"
              value={menu.mealType === "ALMOCO" ? "JANTAR" : "ALMOCO"}
            />
            <span className="text-sm text-emerald-900">
              Este cardápio tem só{" "}
              <strong>{mealLabel(meals[0], mealLabels)}</strong>.
            </span>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-medium hover:bg-emerald-700"
            >
              + Adicionar {menu.mealType === "ALMOCO" ? "Jantar" : "Almoço"}
            </button>
          </form>
          <p className="text-xs text-emerald-700 mt-2">
            A nova refeição entra com os mesmos pratos e dias — depois é só ajustar.
          </p>
        </Card>
      )}

      {/* Grade semanal */}
      {meals.map((meal) => {
        const dias = visibleDaysFor(meal);
        const excluidos = excludedLabelsFor(meal);
        const addaveis = addableDaysFor(meal);
        return (
        <Card key={meal} className="p-5 mb-4">
          <h2 className="font-semibold mb-3">
            <MealTitle
              menuId={menu.id}
              meal={meal}
              label={mealLabel(meal, mealLabels)}
              emoji={meal === "ALMOCO" ? "🍽️" : "🌙"}
              disabled={locked}
            />{" "}
            — Domingo a Sábado
          </h2>

          {/* Excluir/voltar dia — por refeição (almoço ≠ jantar) */}
          {!locked && (excluidos.length > 0 || addaveis.length > 0) && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              {excluidos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-amber-900 mb-2">
                  <span className="font-medium">
                    Dias fora d{meal === "ALMOCO" ? "o" : "o"}{" "}
                    {mealLabel(meal, mealLabels).toLowerCase()}:
                  </span>
                  {excluidos.map((d) => (
                    <form key={d.value} action={addDay} className="inline">
                      <input type="hidden" name="menuId" value={menu.id} />
                      <input type="hidden" name="mealType" value={meal} />
                      <input type="hidden" name="dayOfWeek" value={d.value} />
                      <button
                        type="submit"
                        title={`Voltar ${d.label} ao ${mealLabel(meal, mealLabels).toLowerCase()}`}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-amber-300 px-2 py-0.5 text-emerald-700 hover:bg-emerald-50 font-medium"
                      >
                        ↩ {d.label}
                      </button>
                    </form>
                  ))}
                </div>
              )}
              {addaveis.length > 0 && (
                <form action={addDay} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="menuId" value={menu.id} />
                  <input type="hidden" name="mealType" value={meal} />
                  <span className="text-sm font-medium text-amber-900">Adicionar dia:</span>
                  <select
                    name="dayOfWeek"
                    defaultValue={String(addaveis[0].value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                  >
                    {addaveis.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                  <button type="submit" className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-medium hover:bg-emerald-700">
                    + Adicionar dia
                  </button>
                </form>
              )}
              <p className="text-xs text-amber-700 mt-2">
                Vale só para esta refeição — o dia volta com os mesmos pratos e
                quantidade de outro dia.
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="text-left py-2 px-2 text-slate-500 font-medium border-b border-slate-200">Grupo</th>
                  {dias.map((d) => (
                    <th key={d.value} className="text-left py-2 px-2 text-slate-500 font-medium border-b border-slate-200">
                      <div className="flex items-center justify-between gap-1">
                        <span>{d.label}</span>
                        {!locked && dias.length > 1 && (
                          <form action={excludeDay}>
                            <input type="hidden" name="menuId" value={menu.id} />
                            <input type="hidden" name="mealType" value={meal} />
                            <input type="hidden" name="dayOfWeek" value={d.value} />
                            <button
                              type="submit"
                              title={`Excluir ${d.label} d${meal === "ALMOCO" ? "o almoço" : "o jantar"}`}
                              className="text-red-400 hover:text-red-600 text-xs leading-none"
                            >
                              ✕
                            </button>
                          </form>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupsPresent.map((g) => (
                  <tr key={g.value}>
                    <td className="py-2 px-2 font-medium border-b border-slate-100">{macroGroupLabel(g.value)}</td>
                    {dias.map((d) => {
                      const cells = lookup[meal]?.[g.value]?.[d.value] ?? [];
                      return (
                        <td key={d.value} className="py-1 px-1 border-b border-slate-100 min-w-[150px] align-top">
                          <div className="space-y-2">
                            {cells.map((cell) => (
                              <div key={cell.itemId} className="space-y-1">
                                <MenuItemSelect
                                  menuId={menu.id}
                                  itemId={cell.itemId}
                                  currentPrepId={cell.prepId}
                                  options={prepsByGroup[g.value] ?? []}
                                  disabled={locked}
                                />
                                <div className="flex items-center gap-1">
                                  <ItemGramsInput
                                    key={`g-${cell.itemId}-${cell.grams}`}
                                    menuId={menu.id}
                                    itemId={cell.itemId}
                                    grams={cell.grams}
                                    disabled={locked}
                                  />
                                  {!locked && (
                                    <form action={removeMenuItem}>
                                      <input type="hidden" name="menuId" value={menu.id} />
                                      <input type="hidden" name="itemId" value={cell.itemId} />
                                      <button type="submit" title="Remover item" className="text-red-500 hover:text-red-700 text-xs leading-none">
                                        🗑
                                      </button>
                                    </form>
                                  )}
                                </div>
                              </div>
                            ))}
                            {!locked && (
                              <form action={addMenuItem}>
                                <input type="hidden" name="menuId" value={menu.id} />
                                <input type="hidden" name="group" value={g.value} />
                                <input type="hidden" name="dayOfWeek" value={d.value} />
                                <input type="hidden" name="mealType" value={meal} />
                                <button type="submit" className="text-[11px] font-medium text-emerald-700 hover:underline">
                                  + adicionar
                                </button>
                              </form>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td className="py-2 px-2 font-semibold border-t-2 border-slate-200 text-slate-700">
                    Gramatura total
                  </td>
                  {dias.map((d) => (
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
                <tr>
                  <td className="py-2 px-2 font-medium border-t border-slate-100 text-slate-700">
                    Valor / refeição
                  </td>
                  {dias.map((d) => (
                    <td
                      key={d.value}
                      className="py-2 px-2 font-medium border-t border-slate-100 text-slate-600"
                    >
                      {priceByDay[meal]?.[d.value] != null
                        ? formatBRL(priceByDay[meal][d.value])
                        : "—"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-2 font-semibold border-t border-slate-100 text-slate-700">
                    Marmitas no dia
                  </td>
                  {dias.map((d) => (
                    <td key={d.value} className="py-2 px-2 border-t border-slate-100">
                      {locked ? (
                        <span className="font-semibold">{slotQty(meal, d.value)}</span>
                      ) : (
                        <SlotQtyInput
                          menuId={menu.id}
                          dayOfWeek={d.value}
                          mealType={meal}
                          quantity={slotQty(meal, d.value)}
                        />
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-2 font-semibold text-slate-700">Subtotal do dia</td>
                  {dias.map((d) => {
                    const q = slotQty(meal, d.value);
                    const unit = priceByDay[meal]?.[d.value] ?? 0;
                    return (
                      <td key={d.value} className="py-2 px-2 font-semibold text-emerald-700">
                        {q > 0 ? formatBRL(q * unit) : "—"}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
        );
      })}

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Resumo de preço */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Resumo</h3>
          <div className="mb-3">
            <p className="text-xs text-slate-500 mb-1">Quantidade (clique para preencher igual — grava na hora):</p>
            <QuantitySelect menuId={menu.id} current={menu.quantity} slotUnits={slotUnits} disabled={locked} />
            <p className="text-[11px] text-slate-400 mt-1">
              Para quantidades diferentes por dia, use o campo <strong>“Marmitas no dia”</strong> na grade acima. O total é a soma dos dias.
            </p>
          </div>

          {/* Aumento interno (%) — embutido no preço, NUNCA exibido ao cliente */}
          <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <form action={setMenuIncrease} className="flex items-end gap-2">
              <input type="hidden" name="menuId" value={menu.id} />
              <div className="flex-1">
                <label className="block text-xs font-medium mb-1">Aumento interno (%)</label>
                <input
                  name="increasePct"
                  inputMode="decimal"
                  defaultValue={menu.increasePct ? String(menu.increasePct) : ""}
                  placeholder="0"
                  disabled={locked}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={locked}>Aplicar</Button>
            </form>
            <p className="text-[11px] text-slate-500 mt-1">
              Aumenta o preço de cada refeição deste cardápio. Fica <strong>embutido no valor</strong> e
              <strong> não aparece para o cliente</strong> (nem no link, nem nos PDFs). Deixe 0 para não aplicar.
            </p>
          </div>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Despesa fixa / refeição</dt><dd>{formatBRL(menu.fixedExpense)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Fator de precificação</dt><dd>{menu.priceFactor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</dd></div>
            {menu.increasePct > 0 && (
              <div className="flex justify-between text-slate-500"><dt>Aumento interno embutido (oculto p/ cliente)</dt><dd>+ {menu.increasePct.toLocaleString("pt-BR")}%</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-slate-500">Custo total (insumos + despesa)</dt><dd>{formatBRL(menu.totalCost)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Valor por refeição</dt><dd>{formatBRL(avgUnitPrice)}</dd></div>
            {slotPricing.volumePct > 0 && (
              <>
                <div className="flex justify-between"><dt className="text-slate-500">Subtotal ({menu.quantity} ref. — soma dos dias)</dt><dd>{formatBRL(slotPricing.subtotal)}</dd></div>
                <div className="flex justify-between text-amber-700"><dt>Desconto por volume ({slotPricing.volumePct}%)</dt><dd>- {formatBRL(slotPricing.volumeValue)}</dd></div>
              </>
            )}
            <div className={`flex justify-between ${neg > 0 ? "" : "border-t border-slate-100 pt-1.5 font-semibold"}`}>
              <dt className={neg > 0 ? "text-slate-500" : ""}>{neg > 0 ? `Valor sem desconto (${menu.quantity})` : `Total a cobrar (${menu.quantity})`}</dt>
              <dd className={neg > 0 ? "" : "text-emerald-700"}>{formatBRL(menu.totalPrice)}</dd>
            </div>
            {neg > 0 && (
              <>
                <div className="flex justify-between text-amber-700"><dt>Desconto negociado ({neg}%)</dt><dd>- {formatBRL(menu.totalPrice - netTotal)}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold"><dt>Total com desconto</dt><dd className="text-emerald-700">{formatBRL(netTotal)}</dd></div>
              </>
            )}
          </dl>
          {neg > 0 && (
            <p className="text-[11px] text-slate-400 mt-2">
              No PIX, o desconto do PIX ({PIX_DISCOUNT_PCT}%) SOMA com o desconto negociado ({neg}%).
            </p>
          )}
        </Card>

        {/* Data de entrega */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Data de entrega</h3>
          <form action={setDeliveryDate} className="flex items-end gap-2">
            <input type="hidden" name="menuId" value={menu.id} />
            <fieldset disabled={locked} className="contents">
              <input type="date" name="deliveryDate" defaultValue={toInputDate(menu.deliveryDate)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <Button type="submit" variant="secondary">Salvar</Button>
            </fieldset>
          </form>
          <p className="text-xs text-slate-400 mt-2">Definida pelo atendente. O cliente não poderá alterar.</p>

          {/* Nutricionista vinculado (opcional) */}
          <div className="mt-4 pt-4 border-t border-slate-100">
            <h3 className="font-semibold mb-2 text-sm">Nutricionista</h3>
            <form action={setMenuNutritionist} className="flex items-end gap-2">
              <input type="hidden" name="menuId" value={menu.id} />
              <fieldset disabled={locked} className="contents">
                <select
                  name="nutritionistId"
                  defaultValue={menu.nutritionistId ?? ""}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">— Sem nutricionista —</option>
                  {nutritionists.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}{n.crn ? ` (${n.crn})` : ""}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="secondary">Salvar</Button>
              </fieldset>
            </form>
            <p className="text-xs text-slate-400 mt-2">
              Opcional. {menu.nutritionist ? (
                <>Vinculado: <strong>{menu.nutritionist.name}</strong>{menu.nutritionist.crn ? ` · ${menu.nutritionist.crn}` : ""}.</>
              ) : (
                "Nenhum nutricionista vinculado."
              )}
            </p>
          </div>
        </Card>

        {/* Ações */}
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Ações</h3>
          <fieldset disabled={locked} className="space-y-2 disabled:opacity-60">
            <form action={regenerate}>
              <input type="hidden" name="menuId" value={menu.id} />
              <RegenerateButton disabled={locked} />
            </form>
            <form action={refazerCardapio}>
              <input type="hidden" name="menuId" value={menu.id} />
              <Button type="submit" variant="secondary" className="w-full" disabled={locked}>
                ↻ Refazer (manter pratos)
              </Button>
            </form>
            <p className="text-xs text-slate-400 -mt-1">
              <strong>Novo cardápio</strong>: sorteia pratos novos. <strong>Refazer</strong>:
              mantém os pratos e as gramaturas digitadas, só recalcula os preços.
            </p>
            <form action={setStatus}>
              <input type="hidden" name="menuId" value={menu.id} />
              <input type="hidden" name="status" value="APROVADO" />
              <Button type="submit" className="w-full">✓ Aprovar cardápio</Button>
            </form>
            <div className="flex gap-2">
              <form action={setStatus} className="flex-1">
                <input type="hidden" name="menuId" value={menu.id} />
                <input type="hidden" name="status" value="ENVIADO" />
                <Button type="submit" variant="secondary" className="w-full">Marcar enviado</Button>
              </form>
              <form action={setStatus} className="flex-1">
                <input type="hidden" name="menuId" value={menu.id} />
                <input type="hidden" name="status" value="REPROVADO" />
                <Button type="submit" variant="danger" className="w-full">Reprovar</Button>
              </form>
            </div>
          </fieldset>

          {/* Repetir cardápio — funciona mesmo com o atual aprovado/bloqueado */}
          <div className="mt-3 pt-3 border-t border-slate-100">
            <form action={repeatMenu}>
              <input type="hidden" name="menuId" value={menu.id} />
              <Button type="submit" variant="secondary" className="w-full">
                🔁 Repetir cardápio
              </Button>
            </form>
            <p className="text-xs text-slate-400 mt-1">
              Cria um <strong>novo</strong> cardápio com este conteúdo clonado, aberto para
              editar e enviar o link. O atual é mantido.
            </p>
          </div>
        </Card>
      </div>

      {/* Link público do cliente */}
      <Card className="p-5 mt-4">
        <h3 className="font-semibold mb-3">Link de aprovação do cliente</h3>
        {menu.viewedAt && (
          <div className="mb-3 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            👁️ Visualizado pelo cliente em{" "}
            <strong>
              {menu.viewedAt.toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </strong>
          </div>
        )}
        {menu.clientNote && (
          <div className="mb-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            💬 Mensagem do cliente: <span className="italic">“{menu.clientNote}”</span>
          </div>
        )}
        {menu.clientPaymentMethod && (
          <div className="mb-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            💳 Pagamento escolhido pelo cliente:{" "}
            <strong>
              {{ PIX: `PIX (${PIX_DISCOUNT_PCT}% desc.)`, CREDITO: "Cartão de crédito", VR: "Vale-refeição", VA: "Vale-alimentação" }[menu.clientPaymentMethod] ?? menu.clientPaymentMethod}
            </strong>
            {menu.clientPaymentOption === "LINK" && " · via link"}
            {menu.clientPaymentOption === "ENTREGA" && " · na entrega"}
          </div>
        )}
        {menu.paymentReceipt && (
          <div className="mb-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <span>🧾 Comprovante do pagamento enviado pelo cliente.</span>
            <a
              href={`/api/files/${menu.paymentReceipt}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-700 hover:underline whitespace-nowrap"
            >
              Ver comprovante
            </a>
          </div>
        )}
        {menu.publicToken ? (
          <>
            <CopyLink token={menu.publicToken} />
            <div className="mt-3 space-y-2">
              <WhatsAppSender
                menuId={menu.id}
                hasPhone={!!menu.client.phone}
                defaultMessage={msgWhatsappPadrao}
                officialAvailable={wabaOk}
                chatproAvailable={chatproOk}
              />
              <SendLinkButtons menuId={menu.id} hasEmail={!!menu.client.email} />
            </div>
            <p className="text-xs text-slate-400 mt-2">
              No WhatsApp você escolhe o canal (oficial/não oficial) e edita a mensagem.
              O cliente pode aprovar, reprovar, solicitar alteração e escolher a
              quantidade — mas não pode alterar a data de entrega.
            </p>
          </>
        ) : (
          <form action={ensurePublicLink}>
            <input type="hidden" name="menuId" value={menu.id} />
            <Button type="submit" variant="secondary">Gerar link de aprovação</Button>
          </form>
        )}
      </Card>

      {/* Desconto negociado (sempre visível) */}
      <Card className="p-5 mt-4">
        <h3 className="font-semibold mb-3">Desconto negociado</h3>
        <DiscountCard
          menuId={menu.id}
          userRole={user.role}
          negotiatedPct={menu.negotiatedPct}
          requestedPct={menu.discountRequestedPct}
          locked={locked}
        />
      </Card>

      {/* Pagamento */}
      <Card className="p-5 mt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Pagamento</h3>
          {menu.client.firstPurchase && <Badge color="blue">1ª compra</Badge>}
        </div>
        {menu.status !== "APROVADO" ? (
          <p className="text-sm text-slate-500">
            Aprove o cardápio para configurar o pagamento.
          </p>
        ) : (
          <>
            <PaymentForm
              menuId={menu.id}
              subtotal={menu.totalPrice}
              isFirstPurchase={menu.client.firstPurchase}
              negotiatedPct={menu.negotiatedPct}
              initial={
                menu.payment
                  ? {
                      mainMethod: menu.payment.mainMethod,
                      advanceMethod: menu.payment.advanceMethod,
                      fullPrepaid: menu.payment.fullPrepaid,
                      installments: menu.payment.installments,
                      status: menu.payment.status,
                    }
                  : undefined
              }
            />
          </>
        )}
      </Card>

      {/* Cardápio recebido do cliente */}
      <Card className="p-5 mt-4">
        <h3 className="font-semibold mb-2">Cardápio recebido do cliente</h3>
        <form action={updateSourceText} className="mb-3">
          <input type="hidden" name="menuId" value={menu.id} />
          <fieldset disabled={locked} className="disabled:opacity-60">
            <label className="block text-xs text-slate-500 mb-1">
              Texto enviado pelo cliente (o que foi digitado para gerar o cardápio) — pode editar:
            </label>
            <textarea
              name="sourceText"
              defaultValue={menu.sourceText}
              rows={4}
              placeholder="Ex.: Proteínas: frango, patinho... Carbo: arroz, batata doce..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-2">
              <Button type="submit" variant="secondary">Salvar texto</Button>
            </div>
          </fieldset>
        </form>

        {menu.sourceFile && (() => {
          // Compatível com formato antigo (/uploads/...) e novo (chave servida por /api/files/)
          const fileUrl = menu.sourceFile.startsWith("/")
            ? menu.sourceFile
            : `/api/files/${menu.sourceFile}`;
          return (
            <div className="mb-3">
              {menu.sourceFile.endsWith(".pdf") ? (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-emerald-700 hover:underline"
                >
                  📄 Abrir PDF do cardápio
                </a>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <a href={fileUrl} target="_blank" rel="noreferrer">
                  <img
                    src={fileUrl}
                    alt="Cardápio recebido"
                    className="max-h-72 rounded-lg border border-slate-200"
                  />
                </a>
              )}
            </div>
          );
        })()}

        <div className="pt-1">
          <p className="text-xs text-slate-500 mb-1">
            Anexar PDF ou foto enviado pelo cliente (WhatsApp):
          </p>
          <SourceUpload menuId={menu.id} />
        </div>

        {/* Gerar o cardápio lendo o PDF/foto/texto recebido (IA) */}
        <div className="mt-4 pt-3 border-t border-slate-100">
          <p className="text-sm font-medium mb-1">Gerar cardápio a partir do recebido</p>
          <p className="text-xs text-slate-500 mb-2">
            Lê o texto, PDF ou foto acima e monta o cardápio (almoço/jantar,
            gramaturas e substituições). Requer a chave de IA em Integrações.
          </p>
          <GenerateFromSourceButton menuId={menu.id} disabled={locked} />
        </div>

        {sourceWarnings.length > 0 && (
          <div className="mt-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2">
            <p className="font-medium mb-1">
              ⚠️ {sourceWarnings.length} item(ns) não cadastrado(s) — não foram incluídos no cardápio:
            </p>
            <ul className="list-disc pl-5 space-y-0.5">
              {sourceWarnings.map((w, i) => (
                <li key={i}>
                  {w.dish}
                  {w.grams ? ` (${w.grams}g)` : ""} —{" "}
                  <span className="text-amber-700">{macroGroupLabel(w.group)}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/preparacoes/novo"
              className="inline-block mt-2 text-emerald-700 font-medium hover:underline"
            >
              ➕ Solicitar cadastro de preparação
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
