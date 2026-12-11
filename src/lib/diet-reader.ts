import "server-only";
import { getAnthropicKey } from "@/lib/settings";

// ---------------------------------------------------------------------------
// Leitura inteligente da dieta (PDF / foto / texto) com a API do Claude.
// Extrai a estrutura: dias, almoço/jantar, grupos, pratos, gramaturas e
// substituições. O resultado é aplicado ao cardápio em outro passo.
// ---------------------------------------------------------------------------

export type DietMeal = "ALMOCO" | "JANTAR";
export type DietGroup =
  | "PROTEINA"
  | "CARBOIDRATO"
  | "LEGUMES"
  | "LEGUMINOSOS"
  | "OUTRO";

export interface DietSubstitution {
  name: string;
  grams: number | null;
}

export interface DietItem {
  // 0=domingo..6=sábado; null = vale para todos os dias.
  dayOfWeek: number | null;
  mealType: DietMeal;
  group: DietGroup;
  dish: string; // nome do prato/ingrediente como veio na dieta (ex.: "Frango")
  grams: number | null;
  substitutions: DietSubstitution[];
}

export interface DietPlan {
  meals: DietMeal[]; // refeições presentes na dieta
  items: DietItem[];
  notes: string; // observações livres lidas do documento
}

export interface DietSource {
  text?: string; // texto digitado
  base64?: string; // conteúdo do arquivo (PDF/imagem) em base64
  mediaType?: string; // ex.: application/pdf, image/jpeg, image/png
}

const MODEL = "claude-opus-4-8";

// Schema da ferramenta que força a saída estruturada.
const EXTRACT_TOOL = {
  name: "registrar_dieta",
  description:
    "Registra a dieta lida do documento de forma estruturada, por dia e refeição.",
  input_schema: {
    type: "object",
    properties: {
      meals: {
        type: "array",
        items: { type: "string", enum: ["ALMOCO", "JANTAR"] },
        description: "Refeições presentes na dieta.",
      },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            dayOfWeek: {
              type: ["integer", "null"],
              description:
                "Dia da semana 0=domingo..6=sábado. null se vale para todos os dias.",
            },
            mealType: { type: "string", enum: ["ALMOCO", "JANTAR"] },
            group: {
              type: "string",
              enum: [
                "PROTEINA",
                "CARBOIDRATO",
                "LEGUMES",
                "LEGUMINOSOS",
                "OUTRO",
              ],
            },
            dish: { type: "string" },
            grams: { type: ["number", "null"] },
            substitutions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  grams: { type: ["number", "null"] },
                },
                required: ["name"],
              },
            },
          },
          required: ["mealType", "group", "dish"],
        },
      },
      notes: { type: "string" },
    },
    required: ["meals", "items"],
  },
} as const;

const SYSTEM_PROMPT = `Você lê dietas/cardápios de nutrição (PDF, foto ou texto) de uma empresa de refeições e extrai a estrutura.
Regras:
- Identifique ALMOÇO e JANTAR separadamente. Se a dieta não separa, assuma ALMOCO.
- Classifique cada item em um grupo: PROTEINA, CARBOIDRATO, LEGUMES, LEGUMINOSOS (ou OUTRO).
- Capture a GRAMATURA de cada item exatamente como informada (em gramas). Se não houver, deixe null.
- Capture as LISTAS DE SUBSTITUIÇÃO de cada item (ex.: "Proteína: Frango 120g | Carne 180g | Peixe 200g"), cada substituição com seu nome e gramatura.
- Use dayOfWeek (0=domingo..6=sábado) quando a dieta especifica por dia; se for o mesmo para a semana toda, use null.
- Não invente itens que não estão no documento. Responda SEMPRE chamando a ferramenta registrar_dieta.`;

function userContent(source: DietSource): unknown[] {
  const blocks: unknown[] = [];
  if (source.base64 && source.mediaType) {
    if (source.mediaType === "application/pdf") {
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: source.base64 },
      });
    } else if (source.mediaType.startsWith("image/")) {
      blocks.push({
        type: "image",
        source: { type: "base64", media_type: source.mediaType, data: source.base64 },
      });
    }
  }
  const txt = (source.text ?? "").trim();
  if (txt) blocks.push({ type: "text", text: `Texto da dieta:\n${txt}` });
  blocks.push({
    type: "text",
    text: "Extraia a dieta deste documento chamando a ferramenta registrar_dieta.",
  });
  return blocks;
}

export class DietReaderError extends Error {}

// Lê a dieta com a API do Claude e devolve a estrutura. Lança DietReaderError
// com mensagem amigável quando falta chave ou a API responde erro.
export async function readDietWithAI(source: DietSource): Promise<DietPlan> {
  const key = await getAnthropicKey();
  if (!key) {
    throw new DietReaderError(
      "Configure a chave da API do Claude em Integrações para ler PDF/foto/texto.",
    );
  }
  if (!source.text?.trim() && !source.base64) {
    throw new DietReaderError("Nada para ler: anexe um PDF/foto ou digite o texto.");
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: [EXTRACT_TOOL],
      tool_choice: { type: "tool", name: EXTRACT_TOOL.name },
      messages: [{ role: "user", content: userContent(source) }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new DietReaderError(
      `Falha ao ler a dieta (HTTP ${res.status}). ${body.slice(0, 200)}`,
    );
  }

  const data = (await res.json()) as {
    content?: { type: string; name?: string; input?: unknown }[];
  };
  const toolUse = data.content?.find(
    (c) => c.type === "tool_use" && c.name === EXTRACT_TOOL.name,
  );
  if (!toolUse?.input) {
    throw new DietReaderError("Não consegui interpretar a dieta no documento.");
  }
  return normalizePlan(toolUse.input as Partial<DietPlan>);
}

// --- Casamento da dieta lida com as preparações cadastradas -----------------

export interface PrepRef {
  id: string;
  product: string;
  name: string;
  group: string;
  cost: number; // custo padrão (insumos)
  totalGrams: number; // gramatura padrão
}

export interface Unregistered {
  dish: string;
  group: string;
  grams: number | null;
}

export interface DietAnalysis {
  // Gramatura por grupo lida da dieta (a "medida" padrão do grupo).
  gramsByGroup: Record<string, number>;
  // Gramatura por preparação (cada substituição pode ter a sua própria).
  gramsByPrep: Record<string, number>;
  // Grupos macro que a dieta pede (os ausentes são excluídos do cardápio).
  groups: string[];
  // Preparações que a dieta indica — priorizadas na geração (variada).
  preferIds: string[];
  // Pratos/ingredientes da dieta sem preparação cadastrada.
  unregistered: Unregistered[];
}

// Normaliza nomes: minúsculas, sem acento, e colapsa hífen/espaços. Assim
// "couve flor", "Couve-Flor", "Couve - Flor" viram todos "couve flor".
function norm(s: string): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[-\s]+/g, " ")
    .trim();
}

// Termos de modo de preparo — ignorados ao casar por palavra (não são o ingrediente).
const DESCRIPTORS = new Set([
  "grelhado", "grelhada", "refogado", "refogada", "assado", "assada",
  "cozido", "cozida", "moido", "moida", "desfiado", "desfiada", "cubos",
  "bolonhesa", "empanado", "empanada", "soute", "rustica", "rustico",
  "rodela", "vapor", "pure", "molho", "mostarda", "branco", "branca",
  "integral", "strogonoff", "picadinho", "kibe", "hamburguer", "fatiado",
]);

// Casa um nome (já resolvido por sinônimo) com as preparações de um grupo.
// Casa por inclusão de produto/nome OU por palavra-ingrediente em comum
// (ex.: "Strogonoff de Patinho" casa todos os pratos de "...patinho...").
function matchPreps(name: string, preps: PrepRef[], group: string): PrepRef[] {
  const rn = norm(name);
  if (!rn) return [];
  const words = rn.split(" ").filter((w) => w.length >= 4 && !DESCRIPTORS.has(w));
  return preps.filter((p) => {
    if (group !== "OUTRO" && p.group !== group) return false;
    const pn = norm(p.name);
    const pp = norm(p.product);
    if (pn.includes(rn) || rn.includes(pn) || pp.includes(rn) || rn.includes(pp))
      return true;
    return words.some((w) => pn.includes(w) || pp.includes(w));
  });
}

// Lê a dieta e devolve: gramatura por grupo (medida), as preparações que ela
// indica (para priorizar) e os pratos sem cadastro. A VARIAÇÃO dos pratos fica
// por conta do gerador (generateMenu), que não repete enquanto há opções.
export function analyzeDiet(
  plan: DietPlan,
  preps: PrepRef[],
  synonyms: Record<string, string>,
  allowedMeals: DietMeal[],
): DietAnalysis {
  const gramsByGroup: Record<string, number> = {};
  const gramsByPrep: Record<string, number> = {};
  const groupsSet = new Set<string>();
  const preferIds = new Set<string>();
  const unregistered: Unregistered[] = [];
  const seenUnreg = new Set<string>();

  for (const di of plan.items) {
    if (!allowedMeals.includes(di.mealType)) continue;

    // Prato + cada substituição: cada um com a SUA gramatura.
    const named: { name: string; grams: number | null }[] = [
      { name: di.dish, grams: di.grams },
      ...di.substitutions.map((s) => ({ name: s.name, grams: s.grams })),
    ];
    let matched = false;
    const matchedGroups = new Set<string>();
    for (const item of named) {
      const resolved = synonyms[norm(item.name)] ?? item.name;
      // Casa no grupo indicado pela IA; se nada casar, tenta em QUALQUER grupo
      // (a IA pode classificar errado — a preparação cadastrada é a verdade).
      let ms = matchPreps(resolved, preps, di.group);
      if (ms.length === 0) ms = matchPreps(resolved, preps, "OUTRO");
      for (const p of ms) {
        preferIds.add(p.id);
        matched = true;
        matchedGroups.add(p.group); // grupo REAL da preparação cadastrada
        // Gramatura específica daquela preparação (ex.: Frango 120g).
        if (item.grams && item.grams > 0 && gramsByPrep[p.id] == null) {
          gramsByPrep[p.id] = item.grams;
        }
        if (item.grams && item.grams > 0 && gramsByGroup[p.group] == null) {
          gramsByGroup[p.group] = item.grams;
        }
      }
    }

    if (matched) {
      // Ativa os grupos REAIS dos pratos casados.
      for (const g of matchedGroups) groupsSet.add(g);
    } else {
      // Nada casou: mantém o grupo pedido (será preenchido com cadastrados) e alerta.
      if (di.group !== "OUTRO") {
        groupsSet.add(di.group);
        if (gramsByGroup[di.group] == null) {
          const g = di.grams ?? di.substitutions.find((s) => s.grams)?.grams ?? null;
          if (g && g > 0) gramsByGroup[di.group] = g;
        }
      }
      const k = `${di.group}|${norm(di.dish)}`;
      if (!seenUnreg.has(k)) {
        seenUnreg.add(k);
        unregistered.push({ dish: di.dish, group: di.group, grams: di.grams });
      }
    }
  }

  return {
    gramsByGroup,
    gramsByPrep,
    groups: [...groupsSet],
    preferIds: [...preferIds],
    unregistered,
  };
}

const VALID_MEALS = new Set(["ALMOCO", "JANTAR"]);
const VALID_GROUPS = new Set([
  "PROTEINA",
  "CARBOIDRATO",
  "LEGUMES",
  "LEGUMINOSOS",
  "OUTRO",
]);

function normalizePlan(raw: Partial<DietPlan>): DietPlan {
  const items: DietItem[] = (raw.items ?? [])
    .filter((i) => i && i.dish && VALID_MEALS.has(i.mealType))
    .map((i) => ({
      dayOfWeek:
        typeof i.dayOfWeek === "number" && i.dayOfWeek >= 0 && i.dayOfWeek <= 6
          ? i.dayOfWeek
          : null,
      mealType: i.mealType as DietMeal,
      group: (VALID_GROUPS.has(i.group) ? i.group : "OUTRO") as DietGroup,
      dish: String(i.dish).trim(),
      grams: typeof i.grams === "number" && i.grams > 0 ? i.grams : null,
      substitutions: Array.isArray(i.substitutions)
        ? i.substitutions
            .filter((s) => s && s.name)
            .map((s) => ({
              name: String(s.name).trim(),
              grams: typeof s.grams === "number" && s.grams > 0 ? s.grams : null,
            }))
        : [],
    }));
  const meals = (raw.meals ?? []).filter((m) => VALID_MEALS.has(m)) as DietMeal[];
  return {
    meals: meals.length ? meals : [...new Set(items.map((i) => i.mealType))],
    items,
    notes: String(raw.notes ?? ""),
  };
}
