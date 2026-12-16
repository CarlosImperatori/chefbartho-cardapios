import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Button, LinkButton } from "@/components/ui";
import { PLANS, planPortions } from "@/lib/constants";
import { createChefMenu } from "../actions";
import Link from "next/link";
import ClientCombobox from "./ClientCombobox";

export default async function NovoCardapioPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; erro?: string }>;
}) {
  await requireArea("cardapios");
  const { cliente, erro } = await searchParams;
  const clients = await prisma.client.findMany({ orderBy: { name: "asc" } });
  // Veterinários ativos para vínculo opcional ao cardápio.
  const nutritionists = await prisma.nutritionist.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, crn: true },
  });

  return (
    <div>
      <PageHeader title="Novo cardápio" description="Selecione o cliente, o veterinário (opcional) e o plano. A receita é montada por ingredientes na próxima tela." />

      {clients.length === 0 ? (
        <Card className="p-8 text-center text-slate-500 space-y-3">
          <p>Nenhum cliente cadastrado. Cadastre o cliente para gerar o cardápio.</p>
          <LinkButton href="/clientes">➕ Cadastrar cliente</LinkButton>
        </Card>
      ) : (
        <Card className="p-6 max-w-2xl">
          <form action={createChefMenu} className="space-y-5">
            {erro === "cliente" && <p className="text-sm text-red-600">Selecione um cliente.</p>}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium">Cliente</label>
                <Link href="/clientes" className="text-xs font-medium text-orange hover:underline">
                  ➕ Cadastrar cliente
                </Link>
              </div>
              <ClientCombobox
                clients={clients.map((c) => ({
                  id: c.id,
                  name: c.name,
                  celiac: c.celiac,
                  lactoseFree: c.lactoseFree,
                }))}
                defaultId={cliente}
              />
              <p className="text-xs text-slate-400 mt-1">
                Comece a digitar o nome. Não está na lista? Clique em <strong>Cadastrar cliente</strong>.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium">
                  Veterinário <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Link href="/nutricionistas" className="text-xs font-medium text-orange hover:underline">
                  ➕ Cadastrar veterinário
                </Link>
              </div>
              <select
                name="nutritionistId"
                defaultValue=""
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">— Sem veterinário —</option>
                {nutritionists.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}{n.crn ? ` (${n.crn})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Plano</label>
              <div className="flex flex-wrap gap-3">
                {PLANS.map((p, idx) => (
                  <label key={p.value} className="flex items-center gap-2 text-sm border border-slate-300 rounded-lg px-4 py-2 cursor-pointer">
                    <input type="radio" name="planType" value={p.value} defaultChecked={idx === 0} />
                    {p.label} <span className="text-slate-400">({planPortions(p.value)} porções)</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                A quantidade de porções já vem do plano e pode ser ajustada depois conforme a necessidade do cliente.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Data de entrega <span className="text-slate-400 font-normal">(definida pelo atendente, não editável pelo cliente)</span>
              </label>
              <input type="date" name="deliveryDate" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <Button type="submit">Criar cardápio</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
