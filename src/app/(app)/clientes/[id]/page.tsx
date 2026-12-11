import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, Button, LinkButton } from "@/components/ui";
import { updateClient } from "../actions";
import { menuStatusLabel } from "@/lib/constants";
import { formatBRL } from "@/lib/pricing";
import { notFound } from "next/navigation";
import Link from "next/link";

export default async function ClientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireArea("clientes");
  const { id } = await params;
  const client = await prisma.client.findUnique({
    where: { id },
    include: { menus: { orderBy: { createdAt: "desc" } } },
  });
  if (!client) notFound();

  return (
    <div>
      <PageHeader
        title={client.name}
        description="Dados e restrições do cliente."
        action={<LinkButton href={`/cardapios/novo?cliente=${client.id}`}>+ Novo cardápio</LinkButton>}
      />

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h2 className="font-semibold mb-3">Editar dados</h2>
          <form action={updateClient} className="grid gap-3">
            <input type="hidden" name="id" value={client.id} />
            <div>
              <label className="block text-sm font-medium mb-1">Nome</label>
              <input name="name" defaultValue={client.name} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">WhatsApp</label>
                <input name="phone" defaultValue={client.phone ?? ""} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">E-mail</label>
                <input name="email" type="email" defaultValue={client.email ?? ""} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">CPF / CNPJ</label>
              <input name="document" defaultValue={client.document ?? ""} placeholder="CPF ou CNPJ (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Ingredientes restritos (;)</label>
              <input name="restrictions" defaultValue={client.restrictions} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="celiac" defaultChecked={client.celiac} /> Celíaco
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="lactoseFree" defaultChecked={client.lactoseFree} /> Sem lactose
              </label>
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="firstPurchase" defaultChecked={client.firstPurchase} /> Primeira compra — exigir sinal de 20%
              </label>
              <p className="text-xs text-slate-400 mt-0.5 ml-6">
                Desmarcado = cliente já atendido, sem sinal.
              </p>
            </div>
            <div>
              <Button type="submit">Salvar alterações</Button>
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold mb-3">Cardápios do cliente</h2>
          {client.menus.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum cardápio ainda.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {client.menus.map((m) => (
                <li key={m.id} className="py-2 flex items-center justify-between gap-3">
                  <div>
                    <Link href={`/cardapios/${m.id}`} className="text-emerald-700 hover:underline">
                      {m.quantity} refeições · {menuStatusLabel(m.status)}
                    </Link>
                    {m.changeRequests > 0 && (
                      <span className="ml-2 align-middle">
                        <Badge color="amber">
                          🔁 {m.changeRequests} alteração(ões)
                        </Badge>
                      </span>
                    )}
                    {m.clientAction === "APROVOU" && m.clientActionAt ? (
                      <span className="block text-xs text-slate-400">
                        Aprovado pelo cliente em{" "}
                        {m.clientActionAt.toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    ) : m.approvedByName && m.approvedAt ? (
                      <span className="block text-xs text-slate-400">
                        Autorizado por {m.approvedByName} em{" "}
                        {m.approvedAt.toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-sm text-slate-600 whitespace-nowrap">{formatBRL(m.totalPrice)}</span>
                </li>
              ))}
            </ul>
          )}
          {client.firstPurchase && (
            <p className="mt-3 text-xs text-blue-700 bg-blue-50 rounded-lg px-3 py-2">
              <Badge color="blue">Primeira compra</Badge> Exige sinal de 20% antecipado (PIX ou cartão).
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
