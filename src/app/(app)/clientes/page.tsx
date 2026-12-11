import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, LinkButton } from "@/components/ui";
import { waMeLink } from "@/lib/contact";
import NewClientForm from "./NewClientForm";
import Link from "next/link";

export default async function ClientesPage() {
  await requireArea("clientes");
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { menus: true } } },
  });

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Cadastro de clientes com restrições alimentares."
        action={
          <LinkButton href="/clientes/export" variant="secondary">
            ⬇ Exportar planilha
          </LinkButton>
        }
      />

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-3">Novo cliente</h2>
        <NewClientForm />
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-3">Clientes cadastrados</h2>
        {clients.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum cliente ainda.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-100">
                <th className="py-2 font-medium">Nome</th>
                <th className="py-2 font-medium">Contato</th>
                <th className="py-2 font-medium">Restrições</th>
                <th className="py-2 font-medium text-center">Cardápios</th>
                <th className="py-2 font-medium text-center">1ª compra</th>
                <th className="py-2 font-medium text-right">WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className="border-b border-slate-50">
                  <td className="py-2 font-medium">
                    <Link href={`/clientes/${c.id}`} className="text-emerald-700 hover:underline">{c.name}</Link>
                  </td>
                  <td className="py-2 text-slate-600">
                    {c.phone ?? "—"}
                    {c.email ? <span className="block text-xs text-slate-400">{c.email}</span> : null}
                  </td>
                  <td className="py-2 space-x-1">
                    {c.celiac && <Badge color="amber">Sem glúten</Badge>}
                    {c.lactoseFree && <Badge color="amber">Sem lactose</Badge>}
                    {c.restrictions && <Badge color="red">{c.restrictions}</Badge>}
                    {!c.celiac && !c.lactoseFree && !c.restrictions && <span className="text-slate-400 text-xs">—</span>}
                  </td>
                  <td className="py-2 text-center">{c._count.menus}</td>
                  <td className="py-2 text-center">
                    {c.firstPurchase ? <Badge color="blue">Sim</Badge> : <span className="text-slate-400 text-xs">não</span>}
                  </td>
                  <td className="py-2 text-right">
                    {(() => {
                      const wa = waMeLink(
                        c.phone,
                        `Olá ${c.name.split(" ")[0]}! Aqui é da Chef Barthô. 😊`,
                      );
                      return wa ? (
                        <a href={wa} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline font-medium">
                          Enviar
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      );
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
