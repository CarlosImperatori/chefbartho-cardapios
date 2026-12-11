import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Button, Badge, LinkButton } from "@/components/ui";
import {
  PRODUCTION_STATUS,
  productionStatusColor,
  mealTypeLabel,
} from "@/lib/constants";
import { parseMealLabels, menuMealTypeLabel } from "@/lib/menu";
import StatusControl from "./StatusControl";

type BadgeColor = "slate" | "green" | "amber" | "red" | "blue";

interface OrderCard {
  kind: "menu" | "order";
  id: string;
  clientName: string;
  deliveryDate: Date | null;
  productionStatus: string;
  awaitingNote: string;
  mealLabel: string;
  slotCount: number;
  hasItems: boolean;
  quantity?: number;
  source?: string;
  celiac?: boolean;
  lactoseFree?: boolean;
  restrictions?: string;
}

function todayStr(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function slots(items: { dayOfWeek: number; mealType: string }[]): number {
  return new Set(items.map((i) => `${i.dayOfWeek}-${i.mealType}`)).size;
}

function ordersMealLabel(items: { mealType: string }[]): string {
  const hasA = items.some((i) => i.mealType === "ALMOCO");
  const hasJ = items.some((i) => i.mealType === "JANTAR");
  if (hasA && hasJ) return "Almoço + Jantar";
  if (hasJ) return "Jantar";
  return "Almoço";
}

export default async function OrdensProducaoPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string }>;
}) {
  await requireArea("producao_ordens");
  const { inicio, fim } = await searchParams;

  const today = todayStr();
  const di = inicio || today;
  const df = fim || today;
  const start = new Date(di + "T00:00:00");
  const end = new Date(df + "T23:59:59");

  const [menus, orders] = await Promise.all([
    prisma.menu.findMany({
      where: { status: "APROVADO", deliveryDate: { gte: start, lte: end } },
      include: {
        client: true,
        items: { select: { dayOfWeek: true, mealType: true } },
      },
      orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.productionOrder.findMany({
      where: { deliveryDate: { gte: start, lte: end } },
      include: { items: { select: { dayOfWeek: true, mealType: true } } },
      orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const cards: OrderCard[] = [
    ...menus.map<OrderCard>((m) => ({
      kind: "menu",
      id: m.id,
      clientName: m.client.name,
      deliveryDate: m.deliveryDate,
      productionStatus: m.productionStatus,
      awaitingNote: m.awaitingNote,
      mealLabel: menuMealTypeLabel(m.mealType, parseMealLabels(m.mealLabels)),
      slotCount: slots(m.items),
      hasItems: true,
      quantity: m.quantity,
      celiac: m.client.celiac,
      lactoseFree: m.client.lactoseFree,
      restrictions: m.client.restrictions,
    })),
    ...orders.map<OrderCard>((o) => {
      const hasItems = o.items.length > 0;
      // Ordem de acompanhamento (sem pratos): usa a refeição/qtd salvas no card.
      const mealLabel = hasItems
        ? ordersMealLabel(o.items)
        : o.mealType
          ? mealTypeLabel(o.mealType)
          : "";
      return {
        kind: "order",
        id: o.id,
        clientName: o.clientName,
        deliveryDate: o.deliveryDate,
        productionStatus: o.productionStatus,
        awaitingNote: o.awaitingNote,
        mealLabel,
        slotCount: slots(o.items),
        hasItems,
        quantity: o.quantity ?? undefined,
        source: o.source,
      };
    }),
  ];

  const columns = PRODUCTION_STATUS.map((s) => ({
    ...s,
    cards: cards.filter((c) => c.productionStatus === s.value),
  }));

  return (
    <div>
      <PageHeader
        title="Ordens de produção"
        description="Dietas a produzir, filtradas por data de entrega. Atualize o status e imprima as etiquetas (Zebra 100x70mm)."
        action={
          <LinkButton href="/producao/ordens/nova">+ Dieta manual</LinkButton>
        }
      />

      <Card className="p-5 mb-6">
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Entrega de</label>
            <input
              type="date"
              name="inicio"
              defaultValue={di}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">até</label>
            <input
              type="date"
              name="fim"
              defaultValue={df}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit">Filtrar</Button>
          <span className="text-sm text-slate-500 self-center">
            {cards.length} dieta(s) no período
          </span>
        </form>
      </Card>

      {cards.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">
          Nenhuma dieta a produzir neste período. Crie uma{" "}
          <strong>dieta manual</strong> ou ajuste as datas.
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((col) => (
            <div key={col.value} className="flex flex-col">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-sm font-semibold">{col.label}</span>
                <Badge color={productionStatusColor(col.value) as BadgeColor}>
                  {col.cards.length}
                </Badge>
              </div>
              <div className="flex flex-col gap-3">
                {col.cards.map((c) => (
                  <Card key={`${c.kind}-${c.id}`} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-tight">
                        {c.clientName}
                      </p>
                      {c.kind === "order" && (
                        <Badge color="amber">Manual</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Entrega:{" "}
                      {c.deliveryDate
                        ? new Date(c.deliveryDate).toLocaleDateString("pt-BR")
                        : "—"}
                      {c.kind === "order" && c.source ? ` · ${c.source}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {c.mealLabel && <Badge color="blue">{c.mealLabel}</Badge>}
                      {c.quantity != null && (
                        <Badge color="slate">{c.quantity} ref.</Badge>
                      )}
                      {c.celiac && <Badge color="red">Sem glúten</Badge>}
                      {c.lactoseFree && <Badge color="amber">Sem lactose</Badge>}
                      {c.restrictions && c.restrictions.trim() !== "" && (
                        <Badge color="amber">Restrições</Badge>
                      )}
                    </div>
                    {c.restrictions && c.restrictions.trim() !== "" && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Restringe: {c.restrictions}
                      </p>
                    )}
                    {c.productionStatus === "AGUARDANDO_PRODUTO" && c.awaitingNote && (
                      <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-800">
                        ⏳ Aguardando: <strong>{c.awaitingNote}</strong>
                      </p>
                    )}
                    <div className="mt-3">
                      <StatusControl
                        kind={c.kind}
                        id={c.id}
                        current={c.productionStatus}
                        currentNote={c.awaitingNote}
                      />
                    </div>
                    {c.hasItems && (
                      <a
                        href={`/producao/ordens/${c.id}/etiquetas${
                          c.kind === "order" ? "?tipo=manual" : ""
                        }`}
                        className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline"
                      >
                        🏷 Ver etiquetas ({c.kind === "menu" ? (c.quantity ?? c.slotCount) : c.slotCount})
                      </a>
                    )}
                  </Card>
                ))}
                {col.cards.length === 0 && (
                  <p className="text-xs text-slate-400 px-1 py-4 text-center">
                    —
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
