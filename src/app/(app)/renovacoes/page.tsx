import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge } from "@/components/ui";
import { waMeLink } from "@/lib/contact";
import { dietEndDate, daysUntil } from "@/lib/diet";
import ContactControl from "./ContactControl";
import Link from "next/link";

const ALERT_DAYS = 7;

export default async function RenovacoesPage() {
  await requireArea("renovacoes");

  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      menus: {
        where: { status: "APROVADO" },
        select: { deliveryDate: true, quantity: true, mealType: true },
      },
    },
  });

  const alerts = clients
    .map((c) => {
      const withDate = c.menus
        .filter((m) => m.deliveryDate)
        .sort((a, b) => new Date(b.deliveryDate!).getTime() - new Date(a.deliveryDate!).getTime());
      const last = withDate[0];
      if (!last) return null;
      const delivery = new Date(last.deliveryDate!);
      const end = dietEndDate(delivery, last.quantity, last.mealType);
      const daysLeft = daysUntil(end);
      // Contato só conta para o ciclo atual se foi feito depois da entrega da última
      // dieta. Assim, uma dieta nova (entrega mais recente) reseta o status.
      const contactedAt =
        c.renewalContactAt && new Date(c.renewalContactAt) >= delivery
          ? new Date(c.renewalContactAt)
          : null;
      return { id: c.id, name: c.name, phone: c.phone ?? "", end, daysLeft, contactedAt };
    })
    .filter((r): r is NonNullable<typeof r> => !!r && r.daysLeft <= ALERT_DAYS)
    // Não contatados primeiro (por urgência); já contatados vão para o fim.
    .sort((a, b) => {
      const ac = a.contactedAt ? 1 : 0;
      const bc = b.contactedAt ? 1 : 0;
      return ac - bc || a.daysLeft - b.daysLeft;
    });

  const fmtDate = (d: Date) => d.toLocaleDateString("pt-BR");
  const toInputDate = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Renovações"
        description={`Dietas terminando em até ${ALERT_DAYS} dias. Contate o cliente para preparar a próxima.`}
      />

      <Card className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">🔔 Dietas terminando</h2>
          <Badge color="amber">{alerts.length}</Badge>
        </div>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhuma dieta terminando nos próximos {ALERT_DAYS} dias.
          </p>
        ) : (
          <div className="space-y-2">
            {alerts.map((r) => {
              const firstName = r.name.split(" ")[0];
              const venc =
                r.daysLeft < 0
                  ? `venceu há ${-r.daysLeft} dia(s)`
                  : r.daysLeft === 0
                    ? "termina hoje"
                    : `faltam ${r.daysLeft} dia(s)`;
              const msg = `Olá ${firstName}! Sua dieta da Chef Barthô está ${
                r.daysLeft < 0 ? "vencida" : "acabando"
              } (${venc}). Vamos preparar a próxima? 😊`;
              const wa = waMeLink(r.phone, msg);
              return (
                <div
                  key={r.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                    r.contactedAt
                      ? "border-emerald-100 bg-emerald-50/50"
                      : "border-amber-100 bg-amber-50/50"
                  }`}
                >
                  <div className="min-w-0">
                    <Link href={`/clientes/${r.id}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <span className="text-sm text-slate-500">
                      {" "}· termina {fmtDate(r.end)}{" "}
                      <Badge color={r.daysLeft < 0 ? "red" : "amber"}>{venc}</Badge>
                      {r.contactedAt && (
                        <>
                          {" "}
                          <Badge color="green">✓ contatado em {fmtDate(r.contactedAt)}</Badge>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 text-sm font-medium">
                        WhatsApp
                      </a>
                    )}
                    <Link href={`/cardapios/novo?cliente=${r.id}`} className="rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-3 py-1.5 text-sm font-medium">
                      Nova dieta
                    </Link>
                    <ContactControl
                      clientId={r.id}
                      contactedAt={r.contactedAt ? toInputDate(r.contactedAt) : null}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
