import "server-only";
import { prisma } from "@/lib/prisma";

const PRICE_FACTOR_KEY = "price_factor";
const FIXED_EXPENSE_KEY = "fixed_expense_per_meal";

export const DEFAULT_PRICE_FACTOR = 0.4;

// Fator de precificação global. Preço da refeição = custo total / fator.
export async function getPriceFactor(): Promise<number> {
  const row = await prisma.setting.findUnique({ where: { key: PRICE_FACTOR_KEY } });
  const n = row ? Number(row.value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_PRICE_FACTOR;
}

export async function setPriceFactor(factor: number): Promise<void> {
  const value = String(Number.isFinite(factor) && factor > 0 ? factor : DEFAULT_PRICE_FACTOR);
  await prisma.setting.upsert({
    where: { key: PRICE_FACTOR_KEY },
    update: { value },
    create: { key: PRICE_FACTOR_KEY, value },
  });
}

// Despesa fixa por refeição (R$), somada ao custo de insumos antes do fator.
export async function getFixedExpense(): Promise<number> {
  const row = await prisma.setting.findUnique({ where: { key: FIXED_EXPENSE_KEY } });
  const n = row ? Number(row.value) : 0;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export async function setFixedExpense(value: number): Promise<void> {
  const v = String(Number.isFinite(value) && value >= 0 ? value : 0);
  await prisma.setting.upsert({
    where: { key: FIXED_EXPENSE_KEY },
    update: { value: v },
    create: { key: FIXED_EXPENSE_KEY, value: v },
  });
}

// Descontos por plano (Chef Barthô), em %. Editáveis na Precificação.
// Padrão: Quinzenal 0% · Mensal 3% · Trimestral 7%.
const PLAN_DISCOUNTS_KEY = "plan_discounts";
export const DEFAULT_PLAN_DISCOUNTS: Record<string, number> = {
  QUINZENAL: 0,
  MENSAL: 3,
  TRIMESTRAL: 7,
};

export async function getPlanDiscounts(): Promise<Record<string, number>> {
  const row = await prisma.setting.findUnique({ where: { key: PLAN_DISCOUNTS_KEY } });
  if (!row) return { ...DEFAULT_PLAN_DISCOUNTS };
  try {
    const obj = JSON.parse(row.value);
    const out = { ...DEFAULT_PLAN_DISCOUNTS };
    for (const k of Object.keys(out)) {
      const n = Number(obj[k]);
      if (Number.isFinite(n) && n >= 0 && n <= 100) out[k] = n;
    }
    return out;
  } catch {
    return { ...DEFAULT_PLAN_DISCOUNTS };
  }
}

export async function setPlanDiscounts(map: Record<string, number>): Promise<void> {
  const out = { ...DEFAULT_PLAN_DISCOUNTS };
  for (const k of Object.keys(out)) {
    const n = Number(map[k]);
    if (Number.isFinite(n) && n >= 0 && n <= 100) out[k] = Math.round(n * 100) / 100;
  }
  await prisma.setting.upsert({
    where: { key: PLAN_DISCOUNTS_KEY },
    update: { value: JSON.stringify(out) },
    create: { key: PLAN_DISCOUNTS_KEY, value: JSON.stringify(out) },
  });
}

async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return row?.value ?? null;
}

async function setSetting(key: string, value: string): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

// Configuração do ChatPro (WhatsApp). Banco tem prioridade; cai para o .env.
export async function getChatproConfig(): Promise<{ baseUrl: string; token: string }> {
  const baseUrl =
    (await getSetting("chatpro_base_url")) ?? process.env.CHATPRO_BASE_URL ?? "";
  const token =
    (await getSetting("chatpro_token")) ?? process.env.CHATPRO_TOKEN ?? "";
  return { baseUrl: baseUrl.trim(), token: token.trim() };
}

export async function setChatproConfig(
  baseUrl: string,
  token: string,
): Promise<void> {
  await setSetting("chatpro_base_url", baseUrl.trim());
  if (token.trim()) await setSetting("chatpro_token", token.trim());
}

// WhatsApp OFICIAL — Cloud API (Meta / WhatsApp Business). Banco tem prioridade;
// cai para o .env. Precisa do Phone Number ID e de um token (System User).
export async function getWabaConfig(): Promise<{
  phoneNumberId: string;
  token: string;
}> {
  const phoneNumberId =
    (await getSetting("waba_phone_number_id")) ?? process.env.WABA_PHONE_NUMBER_ID ?? "";
  const token = (await getSetting("waba_token")) ?? process.env.WABA_TOKEN ?? "";
  return { phoneNumberId: phoneNumberId.trim(), token: token.trim() };
}

export async function setWabaConfig(phoneNumberId: string, token: string): Promise<void> {
  await setSetting("waba_phone_number_id", phoneNumberId.trim());
  if (token.trim()) await setSetting("waba_token", token.trim());
}

// Chave da API do Claude (Anthropic) — usada para ler PDF/foto/texto da dieta.
export async function getAnthropicKey(): Promise<string> {
  return (
    (await getSetting("anthropic_api_key")) ??
    process.env.ANTHROPIC_API_KEY ??
    ""
  ).trim();
}

export async function setAnthropicKey(key: string): Promise<void> {
  if (key.trim()) await setSetting("anthropic_api_key", key.trim());
}

export async function hasAnthropicKey(): Promise<boolean> {
  return (await getAnthropicKey()).length > 0;
}

// Mapa de sinônimos de proteína/produto (ex.: "Frango" -> "Peito de Frango").
// Usado para casar o termo lido na dieta com a preparação/ingrediente cadastrado.
const DEFAULT_SYNONYMS: Record<string, string> = {
  frango: "Peito de Frango",
  carne: "Patinho",
  peixe: "Tilápia",
};

export async function getProductSynonyms(): Promise<Record<string, string>> {
  const raw = await getSetting("product_synonyms");
  if (!raw) return { ...DEFAULT_SYNONYMS };
  try {
    return { ...DEFAULT_SYNONYMS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SYNONYMS };
  }
}

export async function setProductSynonyms(map: Record<string, string>): Promise<void> {
  await setSetting("product_synonyms", JSON.stringify(map));
}

// Gramatura padrão por grupo macro (global). Usada como padrão ao gerar/regerar
// um cardápio quando o prato não tem gramatura própria nem gramatura da dieta.
const DEFAULT_GRAMS_KEY = "default_grams_by_group";

export async function getDefaultGramsByGroup(): Promise<Record<string, number>> {
  const raw = await getSetting(DEFAULT_GRAMS_KEY);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    const out: Record<string, number> = {};
    for (const k of Object.keys(obj)) {
      const n = Number(obj[k]);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export async function setDefaultGramsByGroup(map: Record<string, number>): Promise<void> {
  await setSetting(DEFAULT_GRAMS_KEY, JSON.stringify(map));
}
