import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card } from "@/components/ui";
import PreparationForm from "../PreparationForm";

export default async function NovaPreparacaoPage() {
  await requireArea("preparacoes");
  const [ingredients, preparations] = await Promise.all([
    prisma.ingredient.findMany({
      where: { active: true },
      orderBy: [{ group: "asc" }, { name: "asc" }],
    }),
    prisma.preparation.findMany({ select: { product: true }, distinct: ["product"] }),
  ]);

  return (
    <div>
      <PageHeader title="Nova preparação" description="Monte a receita e veja o custo/preço calculado." />
      <Card className="p-6 max-w-3xl">
        <PreparationForm
          ingredients={ingredients}
          products={preparations.map((p) => p.product)}
        />
      </Card>
    </div>
  );
}
