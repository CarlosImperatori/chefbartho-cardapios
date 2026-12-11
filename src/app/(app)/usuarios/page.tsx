import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Badge, LinkButton } from "@/components/ui";
import { toggleUserActive, updateUser } from "./actions";
import { ROLES } from "@/lib/constants";
import NewUserForm from "./NewUserForm";

export default async function UsuariosPage() {
  await requireArea("usuarios");
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });

  return (
    <div>
      <PageHeader
        title="Usuários"
        description="Cadastre os acessos da equipe e defina o perfil de cada um."
        action={
          <LinkButton href="/usuarios/permissoes" variant="secondary">
            🔑 Permissões por perfil
          </LinkButton>
        }
      />

      <Card className="p-5 mb-6">
        <h2 className="font-semibold mb-3">Novo usuário</h2>
        <NewUserForm />
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-3">Chat Interno</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              <th className="py-2 font-medium">Nome</th>
              <th className="py-2 font-medium">E-mail</th>
              <th className="py-2 font-medium">Perfil</th>
              <th className="py-2 font-medium">Status</th>
              <th className="py-2 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-b border-slate-50 ${u.active ? "" : "opacity-60"}`}>
                <td className="py-1.5">
                  <form action={updateUser} id={`u-${u.id}`} className="contents">
                    <input type="hidden" name="id" value={u.id} />
                    <input
                      name="name"
                      defaultValue={u.name}
                      className="w-full rounded-md border border-slate-200 px-2 py-1"
                    />
                  </form>
                </td>
                <td className="py-1.5 text-slate-600">{u.email}</td>
                <td className="py-1.5">
                  <select
                    form={`u-${u.id}`}
                    name="role"
                    defaultValue={u.role}
                    className="rounded-md border border-slate-200 px-2 py-1 bg-white"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-1.5">
                  {u.active ? (
                    <Badge color="green">Ativo</Badge>
                  ) : (
                    <Badge color="red">Inativo</Badge>
                  )}
                </td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <button
                    form={`u-${u.id}`}
                    type="submit"
                    className="text-emerald-700 hover:underline mr-3"
                  >
                    Salvar
                  </button>
                  <form action={toggleUserActive} className="inline">
                    <input type="hidden" name="id" value={u.id} />
                    <button className="text-slate-400 hover:text-slate-700">
                      {u.active ? "Desativar" : "Reativar"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
