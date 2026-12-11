import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import { DEFAULT_PERMISSIONS } from "../src/lib/constants";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

async function main() {
  // ----- Usuário administrador (senha forte via env em produção) -----
  const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@chefbartho.com.br").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? "admin123";
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {}, // não sobrescreve a senha de um admin já existente
    create: {
      name: "Administrador",
      email: adminEmail,
      passwordHash,
      role: "ADMIN",
    },
  });
  console.log("✔ Admin:", adminEmail);

  // ----- Permissões padrão por perfil (só na 1ª vez de cada perfil) -----
  for (const [role, areas] of Object.entries(DEFAULT_PERMISSIONS)) {
    const count = await prisma.rolePermission.count({ where: { role } });
    if (count === 0 && areas.length > 0) {
      await prisma.rolePermission.createMany({
        data: areas.map((area) => ({ role, area })),
      });
    }
  }
  console.log("✔ Permissões padrão garantidas");

  // ----- Precificação global padrão (não sobrescreve se já existir) -----
  const factor = await prisma.setting.findUnique({ where: { key: "price_factor" } });
  if (!factor) {
    await prisma.setting.create({ data: { key: "price_factor", value: "0.4" } });
  }
  const fixed = await prisma.setting.findUnique({ where: { key: "fixed_expense_per_meal" } });
  if (!fixed) {
    await prisma.setting.create({ data: { key: "fixed_expense_per_meal", value: "0" } });
  }

  // Dados de exemplo só quando SEED_SAMPLE=true (não em produção).
  if (process.env.SEED_SAMPLE !== "true") {
    console.log("Seed concluído (sem dados de exemplo).");
    return;
  }

  // ----- Usuário de produção (cozinha) de exemplo -----
  await prisma.user.upsert({
    where: { email: "producao@chefbartho.com.br" },
    update: {},
    create: {
      name: "Cozinha",
      email: "producao@chefbartho.com.br",
      passwordHash: await bcrypt.hash("prod123", 10),
      role: "PRODUCAO",
    },
  });
  console.log("✔ Produção: producao@chefbartho.com.br (senha: prod123)");

  // ----- Ingredientes de exemplo -----
  // unit KG: grossMeasure/netMeasure em GRAMAS; price = Valor do kg (R$/kg).
  // valor da grama = price / netMeasure(g).
  const ingredients = [
    { name: "Patinho moído", group: "PROTEINA", unit: "KG", grossMeasure: 1000, netMeasure: 850, price: 38 },
    { name: "Peito de frango", group: "PROTEINA", unit: "KG", grossMeasure: 1000, netMeasure: 870, price: 22 },
    { name: "Arroz integral", group: "CARBOIDRATO", unit: "KG", grossMeasure: 1000, netMeasure: 1000, price: 8 },
    { name: "Batata doce", group: "CARBOIDRATO", unit: "KG", grossMeasure: 1000, netMeasure: 900, price: 6 },
    { name: "Brócolis", group: "LEGUMES", unit: "KG", grossMeasure: 1000, netMeasure: 800, price: 12 },
    { name: "Cenoura", group: "LEGUMES", unit: "KG", grossMeasure: 1000, netMeasure: 880, price: 5 },
    { name: "Feijão preto", group: "LEGUMINOSOS", unit: "KG", grossMeasure: 1000, netMeasure: 1000, price: 9 },
    { name: "Lentilha", group: "LEGUMINOSOS", unit: "KG", grossMeasure: 1000, netMeasure: 1000, price: 14 },
  ];
  for (const i of ingredients) {
    await prisma.ingredient.upsert({
      where: { name_group: { name: i.name, group: i.group } },
      update: {},
      create: i,
    });
  }
  console.log(`✔ ${ingredients.length} ingredientes de exemplo`);

  // ----- Preparações de exemplo (produto -> subproduto) -----
  const ing = async (name: string, group: string) => {
    const r = await prisma.ingredient.findUnique({
      where: { name_group: { name, group } },
    });
    if (!r) throw new Error(`Ingrediente não encontrado: ${name}/${group}`);
    return r.id;
  };

  const preps: {
    product: string;
    name: string;
    group: string;
    lines: { id: string; grams: number }[];
  }[] = [
    { product: "Carne", name: "Picadinho de patinho", group: "PROTEINA", lines: [{ id: await ing("Patinho moído", "PROTEINA"), grams: 120 }] },
    { product: "Carne", name: "Patinho moído refogado", group: "PROTEINA", lines: [{ id: await ing("Patinho moído", "PROTEINA"), grams: 120 }] },
    { product: "Frango", name: "Frango grelhado", group: "PROTEINA", lines: [{ id: await ing("Peito de frango", "PROTEINA"), grams: 130 }] },
    { product: "Frango", name: "Frango desfiado", group: "PROTEINA", lines: [{ id: await ing("Peito de frango", "PROTEINA"), grams: 130 }] },
    { product: "Arroz", name: "Arroz integral", group: "CARBOIDRATO", lines: [{ id: await ing("Arroz integral", "CARBOIDRATO"), grams: 100 }] },
    { product: "Batata doce", name: "Batata doce assada", group: "CARBOIDRATO", lines: [{ id: await ing("Batata doce", "CARBOIDRATO"), grams: 120 }] },
    { product: "Legumes", name: "Brócolis no vapor", group: "LEGUMES", lines: [{ id: await ing("Brócolis", "LEGUMES"), grams: 80 }] },
    { product: "Legumes", name: "Cenoura refogada", group: "LEGUMES", lines: [{ id: await ing("Cenoura", "LEGUMES"), grams: 80 }] },
    { product: "Feijão", name: "Feijão preto", group: "LEGUMINOSOS", lines: [{ id: await ing("Feijão preto", "LEGUMINOSOS"), grams: 90 }] },
    { product: "Lentilha", name: "Lentilha refogada", group: "LEGUMINOSOS", lines: [{ id: await ing("Lentilha", "LEGUMINOSOS"), grams: 90 }] },
  ];

  for (const p of preps) {
    const existing = await prisma.preparation.findUnique({
      where: { product_name: { product: p.product, name: p.name } },
    });
    if (existing) continue;
    await prisma.preparation.create({
      data: {
        product: p.product,
        name: p.name,
        group: p.group,
        ingredients: { create: p.lines.map((l) => ({ ingredientId: l.id, grams: l.grams })) },
      },
    });
  }
  console.log(`✔ ${preps.length} preparações de exemplo`);

  console.log("Seed concluído.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
