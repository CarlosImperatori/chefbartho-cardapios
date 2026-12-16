"use server";

import { prisma } from "@/lib/prisma";
import { requireArea } from "@/lib/permissions";
import { MACRO_GROUPS, MACRO_GROUP_VALUES, INGREDIENT_UNIT_VALUES, PLAN_VALUES } from "@/lib/constants";
import { setPriceFactor, setFixedExpense, setDefaultGramsByGroup, setPlanDiscounts } from "@/lib/settings";
import { revalidatePath } from "next/cache";

export interface FormState {
  error?: string;
  ok?: boolean;
}

function parseNum(v: FormDataEntryValue | null): number {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function readFields(formData: FormData) {
  const unit = String(formData.get("unit") ?? "KG");
  let netMeasure = parseNum(formData.get("netMeasure"));
  if (netMeasure <= 0) netMeasure = 1; // evita divisão por zero
  return {
    name: String(formData.get("name") ?? "").trim(),
    group: String(formData.get("group") ?? ""),
    unit: INGREDIENT_UNIT_VALUES.includes(unit as never) ? unit : "KG",
    grossMeasure: parseNum(formData.get("grossMeasure")),
    netMeasure,
    price: parseNum(formData.get("price")),
    containsGluten: formData.get("containsGluten") === "on",
    containsLactose: formData.get("containsLactose") === "on",
  };
}

export async function createIngredient(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireArea("ingredientes");
  const data = readFields(formData);
  if (!data.name) return { error: "Informe o nome do ingrediente." };
  if (!MACRO_GROUP_VALUES.includes(data.group as never)) {
    return { error: "Selecione um grupo válido." };
  }

  const exists = await prisma.ingredient.findUnique({
    where: { name_group: { name: data.name, group: data.group } },
  });
  if (exists) return { error: "Já existe este ingrediente neste grupo." };

  await prisma.ingredient.create({ data });
  revalidatePath("/ingredientes");
  return { ok: true };
}

export async function updateIngredient(formData: FormData) {
  await requireArea("ingredientes");
  const id = String(formData.get("id"));
  const data = readFields(formData);
  if (!data.name || !MACRO_GROUP_VALUES.includes(data.group as never)) return;
  await prisma.ingredient.update({ where: { id }, data });
  revalidatePath("/ingredientes");
}

export async function toggleIngredient(formData: FormData) {
  await requireArea("ingredientes");
  const id = String(formData.get("id"));
  const ing = await prisma.ingredient.findUnique({ where: { id } });
  if (ing) {
    await prisma.ingredient.update({
      where: { id },
      data: { active: !ing.active },
    });
    revalidatePath("/ingredientes");
  }
}

// ---------------------------------------------------------------------------
// Importar ingredientes de uma planilha (CSV) — o mesmo formato que o
// "Exportar planilha" gera (Ingredientes de outra loja/sistema). Faz upsert por
// (nome + grupo) e importa SÓ os grupos selecionados.
// ---------------------------------------------------------------------------

export interface ImportState {
  error?: string;
  ok?: boolean;
  created?: number;
  updated?: number;
  skipped?: number;
}

// Número no formato pt-BR ("1.234,56" ou "8,00") -> number.
function parsePtNum(s: string): number {
  const n = Number(String(s ?? "").trim().replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

// Parser de CSV (separador ';', com aspas e aspas escapadas "").
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ";") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c === "\r") { /* ignora */ }
    else field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

const LABEL_TO_GROUP = new Map(
  MACRO_GROUPS.map((g) => [g.label.toLowerCase(), g.value]),
);

export async function importIngredients(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  await requireArea("ingredientes");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Selecione um arquivo CSV (o exportado em Ingredientes)." };
  }
  // Grupos que o usuário marcou para importar.
  const allow = new Set<string>(
    MACRO_GROUP_VALUES.filter((g) => formData.get(`g_${g}`) === "on"),
  );
  if (allow.size === 0) return { error: "Selecione ao menos um grupo para importar." };

  const text = (await file.text()).replace(/^﻿/, "");
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  if (rows.length < 2) return { error: "Planilha vazia ou sem linhas de dados." };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iGrupo = col("grupo");
  const iNome = col("ingrediente");
  const iUnid = col("unidade");
  const iValor = col("valor (r$)");
  const iBruto = col("peso bruto");
  const iLiq = col("peso líquido");
  const iGlu = col("glúten");
  const iLac = col("lactose");
  const iAtivo = col("ativo");
  if (iGrupo < 0 || iNome < 0) {
    return { error: "Planilha não reconhecida (faltam as colunas Grupo e Ingrediente)." };
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (row[iNome] ?? "").trim();
    const rawGroup = (row[iGrupo] ?? "").trim();
    const group =
      LABEL_TO_GROUP.get(rawGroup.toLowerCase()) ??
      (MACRO_GROUP_VALUES.includes(rawGroup.toUpperCase() as never)
        ? rawGroup.toUpperCase()
        : undefined);
    if (!name || !group || !allow.has(group)) {
      skipped++;
      continue;
    }
    const unitRaw = (iUnid >= 0 ? row[iUnid] : "KG").trim().toUpperCase();
    const unit = INGREDIENT_UNIT_VALUES.includes(unitRaw as never) ? unitRaw : "KG";
    let netMeasure = iLiq >= 0 ? parsePtNum(row[iLiq]) : 1;
    if (netMeasure <= 0) netMeasure = 1;
    const data = {
      name,
      group,
      unit,
      grossMeasure: iBruto >= 0 ? parsePtNum(row[iBruto]) : 0,
      netMeasure,
      price: iValor >= 0 ? parsePtNum(row[iValor]) : 0,
      containsGluten: iGlu >= 0 ? /sim/i.test(row[iGlu] ?? "") : false,
      containsLactose: iLac >= 0 ? /sim/i.test(row[iLac] ?? "") : false,
      // "Ativo" = Não -> inativo; qualquer outra coisa (ou ausente) -> ativo.
      active: iAtivo >= 0 ? !/n[aã]o/i.test(row[iAtivo] ?? "") : true,
    };
    const existing = await prisma.ingredient.findUnique({
      where: { name_group: { name, group } },
    });
    if (existing) {
      await prisma.ingredient.update({ where: { id: existing.id }, data });
      updated++;
    } else {
      await prisma.ingredient.create({ data });
      created++;
    }
  }
  revalidatePath("/ingredientes");
  return { ok: true, created, updated, skipped };
}

// Precificação global do cardápio: despesa fixa por refeição + fator.
// Preço da refeição = (insumos + despesa fixa) ÷ fator.
export async function savePricing(formData: FormData) {
  await requireArea("ingredientes");
  await setFixedExpense(parseNum(formData.get("fixedExpense")));
  await setPriceFactor(parseNum(formData.get("priceFactor")));

  // Gramatura padrão por grupo (vazio = sem padrão para o grupo).
  const grams: Record<string, number> = {};
  for (const g of MACRO_GROUP_VALUES) {
    const n = parseNum(formData.get(`grams_${g}`));
    if (n > 0) grams[g] = n;
  }
  await setDefaultGramsByGroup(grams);

  // Descontos por plano (Quinzenal / Mensal / Trimestral), em %.
  const discounts: Record<string, number> = {};
  for (const p of PLAN_VALUES) discounts[p] = parseNum(formData.get(`plan_${p}`));
  await setPlanDiscounts(discounts);

  revalidatePath("/ingredientes");
  revalidatePath("/cardapios");
}
