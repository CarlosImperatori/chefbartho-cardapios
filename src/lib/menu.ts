// Lógica de geração de cardápio.
//
// Regras atendidas:
//  - almoço, jantar ou ambos
//  - calendário de domingo (0) a sábado (6)
//  - filtros: celíaco (sem glúten), intolerante à lactose, ingredientes restritos
//  - variedade: não repete a mesma preparação ao longo da semana enquanto houver
//    opções suficientes no grupo (rotação round-robin por grupo)
//  - cada refeição (marmita) = 1 preparação por grupo macro disponível

import { MACRO_GROUP_VALUES } from "@/lib/constants";
import { round2 } from "@/lib/pricing";

export interface PrepForGen {
  id: string;
  product: string;
  name: string;
  group: string;
  containsGluten: boolean;
  containsLactose: boolean;
  price: number; // preço de venda por porção (já com margem)
  cost: number; // custo de insumos por porção
  totalGrams: number; // soma da gramatura padrão dos ingredientes
  ingredientNames: string[];
}

export interface ClientFilters {
  celiac: boolean;
  lactoseFree: boolean;
  restrictions: string; // "Cenoura; Brócolis"
}

export interface GeneratedItem {
  dayOfWeek: number;
  mealType: "ALMOCO" | "JANTAR";
  preparationId: string;
  group: string;
  totalGrams: number;
  cost: number;
  price: number;
}

export interface GenerationResult {
  items: GeneratedItem[];
  warnings: string[];
  slotCount: number; // nº de marmitas na grade semanal
  avgMealCost: number;
  avgMealPrice: number;
}

export function restrictedList(restrictions: string): string[] {
  return restrictions
    .split(";")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowed(prep: PrepForGen, client: ClientFilters): boolean {
  if (client.celiac && prep.containsGluten) return false;
  if (client.lactoseFree && prep.containsLactose) return false;
  const restricted = restrictedList(client.restrictions);
  if (restricted.length) {
    const names = prep.ingredientNames.map((n) => n.toLowerCase());
    if (names.some((n) => restricted.some((r) => n.includes(r)))) return false;
  }
  return true;
}

export function mealsFor(mealType: string): ("ALMOCO" | "JANTAR")[] {
  if (mealType === "AMBOS") return ["ALMOCO", "JANTAR"];
  if (mealType === "JANTAR") return ["JANTAR"];
  return ["ALMOCO"];
}

// Títulos customizados por refeição (Menu.mealLabels em JSON). Se não houver
// título customizado, usa o padrão "Almoço" / "Jantar".
export function parseMealLabels(json: string): Record<string, string> {
  try {
    const o = JSON.parse(json || "{}");
    return o && typeof o === "object" ? (o as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function mealLabel(
  meal: string,
  labels: Record<string, string> = {},
): string {
  const custom = labels[meal]?.trim();
  if (custom) return custom;
  return meal === "ALMOCO" ? "Almoço" : "Jantar";
}

// Rótulo do tipo de refeição do cardápio inteiro, com os títulos customizados.
// AMBOS = "<almoço> + <jantar>". Substitui mealTypeLabel onde há mealLabels.
export function menuMealTypeLabel(
  mealType: string,
  labels: Record<string, string> = {},
): string {
  if (mealType === "AMBOS") {
    return `${mealLabel("ALMOCO", labels)} + ${mealLabel("JANTAR", labels)}`;
  }
  return mealLabel(mealType, labels);
}

const DAYS = [0, 1, 2, 3, 4, 5, 6]; // domingo a sábado

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function hayOf(p: PrepForGen): string {
  return norm([p.product, p.name, ...p.ingredientNames].join(" "));
}
// Identifica feijão e arroz pelo produto/nome/ingredientes.
export function isFeijao(p: PrepForGen): boolean {
  return hayOf(p).includes("feij");
}
export function isArroz(p: PrepForGen): boolean {
  return hayOf(p).includes("arroz");
}

export function generateMenu(
  preparations: PrepForGen[],
  client: ClientFilters,
  mealType: string,
  // Grupos macro a gerar. Vazio/undefined = todos. Usado para excluir grupos
  // que a dieta não pede (ex.: sem carboidrato/leguminosos).
  allowedGroups?: string[],
  // Dias da semana a excluir POR refeição (0=Dom..6=Sáb). Vazio = todos os dias.
  // Ex.: { ALMOCO: [1], JANTAR: [] } exclui a segunda só do almoço.
  excludedByMeal?: { ALMOCO?: number[]; JANTAR?: number[] },
): GenerationResult {
  const allowed = preparations.filter((p) => isAllowed(p, client));
  const meals = mealsFor(mealType);
  const warnings: string[] = [];
  const items: GeneratedItem[] = [];

  // Slots (uma marmita por dia/refeição) e o que já foi escolhido em cada um.
  // Cada refeição pode excluir dias diferentes (almoço ≠ jantar).
  const slots: { dayOfWeek: number; mealType: "ALMOCO" | "JANTAR" }[] = [];
  for (const day of DAYS)
    for (const meal of meals) {
      if ((excludedByMeal?.[meal] ?? []).includes(day)) continue;
      slots.push({ dayOfWeek: day, mealType: meal });
    }
  const slotCount = slots.length;
  const chosen = new Map<string, Record<string, PrepForGen>>();
  const keyOf = (day: number, meal: string) => `${day}-${meal}`;

  const groups =
    allowedGroups && allowedGroups.length
      ? MACRO_GROUP_VALUES.filter((g) => allowedGroups.includes(g))
      : MACRO_GROUP_VALUES;

  for (const group of groups) {
    const pool = allowed.filter((p) => p.group === group);
    if (pool.length === 0) {
      warnings.push(
        `Nenhuma preparação disponível para o grupo ${group} (após filtros do cliente).`,
      );
      continue;
    }
    if (pool.length < slotCount) {
      warnings.push(
        `Grupo ${group}: apenas ${pool.length} opção(ões) para ${slotCount} refeições — haverá repetição.`,
      );
    }

    let idx = 0;
    for (const slot of slots) {
      const key = keyOf(slot.dayOfWeek, slot.mealType);
      let prep: PrepForGen | undefined;

      if (group === "LEGUMINOSOS") {
        // REGRA: feijão só pode ir com arroz. Demais leguminosos, qualquer carbo.
        const carbo = chosen.get(key)?.["CARBOIDRATO"];
        const carboIsArroz = !!carbo && isArroz(carbo);
        // Próximo da rotação que respeita a regra (mantém a variedade).
        for (let k = 0; k < pool.length; k++) {
          const cand = pool[(idx + k) % pool.length];
          if (carboIsArroz || !isFeijao(cand)) {
            prep = cand;
            idx = ((idx + k) % pool.length) + 1;
            break;
          }
        }
        // Só há feijão e o carbo não é arroz -> este dia fica sem leguminoso.
        if (!prep) continue;
      } else {
        prep = pool[idx % pool.length];
        idx++;
      }

      const rec = chosen.get(key) ?? {};
      rec[group] = prep;
      chosen.set(key, rec);
      items.push({
        dayOfWeek: slot.dayOfWeek,
        mealType: slot.mealType,
        preparationId: prep.id,
        group,
        totalGrams: prep.totalGrams,
        cost: prep.cost,
        price: prep.price,
      });
    }
  }

  // Aviso: há feijão cadastrado mas nenhum arroz -> feijão nunca entra.
  const hasFeijao = allowed.some((p) => p.group === "LEGUMINOSOS" && isFeijao(p));
  const hasArroz = allowed.some((p) => p.group === "CARBOIDRATO" && isArroz(p));
  if (hasFeijao && !hasArroz) {
    warnings.push(
      "Há feijão cadastrado, mas nenhum arroz — pela regra, o feijão não será incluído (feijão só acompanha arroz).",
    );
  }

  const totalCost = items.reduce((s, i) => s + i.cost, 0);
  const totalPrice = items.reduce((s, i) => s + i.price, 0);
  const avgMealCost = slotCount ? round2(totalCost / slotCount) : 0;
  const avgMealPrice = slotCount ? round2(totalPrice / slotCount) : 0;

  return { items, warnings, slotCount, avgMealCost, avgMealPrice };
}
