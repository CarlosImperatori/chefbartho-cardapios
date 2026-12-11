import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, Button } from "@/components/ui";
import { AREAS, EDITABLE_ROLES, roleLabel } from "@/lib/constants";
import { savePermissions } from "./actions";
import Link from "next/link";

export default async function PermissoesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  await requireArea("usuarios");
  const { ok } = await searchParams;

  const rows = await prisma.rolePermission.findMany();
  const has = (role: string, area: string) =>
    rows.some((r) => r.role === role && r.area === area);

  return (
    <div>
      <PageHeader
        title="Permissões por perfil"
        description="Marque o que cada perfil pode acessar. O Administrador tem acesso total (fixo)."
        action={
          <Link
            href="/usuarios"
            className="text-sm text-slate-600 hover:underline self-center"
          >
            ← Voltar
          </Link>
        }
      />

      {ok && (
        <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2 text-sm">
          Permissões salvas. As mudanças já valem para os usuários.
        </div>
      )}

      <Card className="p-5">
        <form action={savePermissions}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-4 font-medium">Área</th>
                  <th className="py-2 px-3 font-medium text-center">Administrador</th>
                  {EDITABLE_ROLES.map((role) => (
                    <th key={role} className="py-2 px-3 font-medium text-center">
                      {roleLabel(role)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {AREAS.map((area) => (
                  <tr key={area.key} className="border-b border-slate-50">
                    <td className="py-2 pr-4 font-medium">{area.label}</td>
                    <td className="py-2 px-3 text-center text-emerald-600">✓</td>
                    {EDITABLE_ROLES.map((role) => (
                      <td key={role} className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          name={`perm:${role}:${area.key}`}
                          defaultChecked={has(role, area.key)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5">
            <Button type="submit">Salvar permissões</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
