import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card } from "@/components/ui";
import NewNutritionistForm from "./NewNutritionistForm";
import { updateNutritionist, toggleNutritionist } from "./actions";

export default async function NutricionistasPage() {
  await requireArea("nutricionistas");
  const nutritionists = await prisma.nutritionist.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { menus: true } } },
  });

  const cls = "w-full rounded-md border border-slate-200 px-2 py-1 text-sm";

  return (
    <div>
      <PageHeader
        title="Nutricionistas"
        description="Cadastro de nutricionistas. Ao criar um cardápio, você pode (ou não) vincular um nutricionista."
      />

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-3">Novo nutricionista</h2>
        <NewNutritionistForm />
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-3">Nutricionistas cadastrados</h2>
        {nutritionists.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum nutricionista cadastrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 font-medium">Nome</th>
                  <th className="py-2 font-medium w-40">CRN</th>
                  <th className="py-2 font-medium w-40">Telefone</th>
                  <th className="py-2 font-medium w-56">E-mail</th>
                  <th className="py-2 font-medium text-center w-24">Cardápios</th>
                  <th className="py-2 font-medium text-right w-40">Ações</th>
                </tr>
              </thead>
              <tbody>
                {nutritionists.map((n) => (
                  <tr key={n.id} className={`border-b border-slate-50 ${n.active ? "" : "opacity-50"}`}>
                    <td className="py-1.5">
                      <form action={updateNutritionist} id={`fn-${n.id}`} className="contents">
                        <input type="hidden" name="id" value={n.id} />
                        <input name="name" defaultValue={n.name} className={cls} />
                      </form>
                    </td>
                    <td className="py-1.5">
                      <input form={`fn-${n.id}`} name="crn" defaultValue={n.crn} className={cls} />
                    </td>
                    <td className="py-1.5">
                      <input form={`fn-${n.id}`} name="phone" defaultValue={n.phone ?? ""} className={cls} />
                    </td>
                    <td className="py-1.5">
                      <input form={`fn-${n.id}`} name="email" defaultValue={n.email ?? ""} className={cls} />
                    </td>
                    <td className="py-1.5 text-center">{n._count.menus}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      <button form={`fn-${n.id}`} type="submit" className="text-emerald-700 hover:underline mr-3">Salvar</button>
                      <form action={toggleNutritionist} className="inline">
                        <input type="hidden" name="id" value={n.id} />
                        <button className="text-slate-400 hover:text-slate-700">
                          {n.active ? "Desativar" : "Ativar"}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
