import { requireArea } from "@/lib/permissions";
import { PageHeader, Card } from "@/components/ui";
import Link from "next/link";
import ManualOrderForm from "./ManualOrderForm";

const ERROS: Record<string, string> = {
  nome: "Informe o nome do cliente.",
  data: "Informe a data de entrega.",
};

export default async function NovaDietaManualPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  await requireArea("producao_ordens");
  const { erro } = await searchParams;

  return (
    <div>
      <PageHeader
        title="Nova dieta manual"
        description="Para cardápios de terceiros (ex.: Chef Bartho) — controle de produção e etiquetas. Os pratos são opcionais: sem eles, a ordem entra no kanban só para acompanhar a produção."
        action={
          <Link
            href="/producao/ordens"
            className="text-sm text-slate-600 hover:underline self-center"
          >
            ← Voltar
          </Link>
        }
      />

      {erro && ERROS[erro] && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 text-red-700 px-4 py-2 text-sm">
          {ERROS[erro]}
        </div>
      )}

      <Card className="p-6">
        <ManualOrderForm />
      </Card>
    </div>
  );
}
