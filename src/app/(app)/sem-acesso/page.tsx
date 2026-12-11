import { requireUser } from "@/lib/auth";
import { PageHeader, Card } from "@/components/ui";

export default async function SemAcessoPage() {
  const user = await requireUser();
  return (
    <div>
      <PageHeader title="Sem acesso" />
      <Card className="p-8 text-center text-slate-600">
        <p className="text-3xl mb-2">🔒</p>
        <p className="font-medium">
          Seu perfil ({user.role}) não tem acesso a nenhuma área no momento.
        </p>
        <p className="text-sm text-slate-500 mt-1">
          Peça ao administrador para liberar acessos em Usuários → Permissões.
        </p>
      </Card>
    </div>
  );
}
