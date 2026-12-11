import { requireArea } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card } from "@/components/ui";
import PreparationForm from "../PreparationForm";
import { notFound } from "next/navigation";

export default async function EditarPreparacaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireArea("preparacoes");
  const { id } = await params;

  const [prep, ingredients, products] = await Promise.all([
    prisma.preparation.findUnique({
      where: { id },
      include: { ingredients: true },
    }),
    prisma.ingredient.findMany({
      where: { active: true },
      orderBy: [{ group: "asc" }, { name: "asc" }],
    }),
    prisma.preparation.findMany({ select: { product: true }, distinct: ["product"] }),
  ]);

  if (!prep) notFound();

  // Detecta se o glúten/lactose foi marcado manualmente (não vindo dos ingredientes)
  const ingIds = prep.ingredients.map((i) => i.ingredientId);
  const ingData = ingredients.filter((i) => ingIds.includes(i.id));
  const derivedGluten = ingData.some((i) => i.containsGluten);
  const derivedLactose = ingData.some((i) => i.containsLactose);

  return (
    <div>
      <PageHeader title={`Editar: ${prep.name}`} description={`Produto: ${prep.product}`} />
      <Card className="p-6 max-w-3xl">
        <PreparationForm
          ingredients={ingredients}
          products={products.map((p) => p.product)}
          initial={{
            id: prep.id,
            product: prep.product,
            name: prep.name,
            group: prep.group,
            manualGluten: prep.containsGluten && !derivedGluten,
            manualLactose: prep.containsLactose && !derivedLactose,
            lines: prep.ingredients.map((i) => ({
              ingredientId: i.ingredientId,
              grams: i.grams,
            })),
          }}
        />
      </Card>
    </div>
  );
}
