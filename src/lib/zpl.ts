// Geração de etiquetas ZPL para impressora Zebra.
// Etiqueta de 100 mm x 70 mm. Assumimos 203 dpi (8 dots/mm):
//   largura 100 mm = 800 dots, altura 70 mm = 560 dots.
// Se a sua Zebra for 300 dpi, troque DPMM para 12.

import { mealTypeLabel, weekDayLabel } from "@/lib/constants";

const DPMM = 8; // dots por mm (203 dpi). Use 12 para 300 dpi.
const WIDTH = 100 * DPMM; // 800
const HEIGHT = 70 * DPMM; // 560

// Um prato (receita) do dia com a gramatura total do prato.
export interface CompEntry {
  recipe: string;
  grams: number; // gramatura do prato (total)
}

export interface LabelInput {
  client: string;
  composition: CompEntry[]; // pratos do dia (ordenados por grupo)
  dayOfWeek: number; // 0..6
  mealType: string; // ALMOCO | JANTAR
  mealLabel?: string; // título customizado da refeição (sobrepõe o padrão)
  producedAt: Date | null; // data de fabricação (finalização no kanban)
}

const VALIDADE_DIAS = 90;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}
function brDate(d: Date): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// Lote/validade a partir da data de fabricação. Sem data (não finalizado),
// usa a data atual. Lote diário no formato L+AAMMDD (ex.: L260518).
export function productionBatch(producedAt: Date | null) {
  const fab = producedAt ? new Date(producedAt) : new Date();
  const val = new Date(fab);
  val.setDate(val.getDate() + VALIDADE_DIAS);
  const yy = String(fab.getFullYear()).slice(2);
  const lote = `L${yy}${pad2(fab.getMonth() + 1)}${pad2(fab.getDate())}`;
  return {
    fabLabel: brDate(fab),
    validadeLabel: brDate(val),
    lote,
    dias: VALIDADE_DIAS,
  };
}

export function formatGrams(g: number): string {
  if (!g || g <= 0) return "";
  const n = Number.isInteger(g) ? String(g) : g.toFixed(1).replace(".", ",");
  return `${n} g`;
}

// Linha de um prato com a gramatura. Ex.: "Picadinho de patinho 120 g"
export function compositionLine(c: CompEntry): string {
  const g = formatGrams(c.grams);
  return g ? `${c.recipe} ${g}` : c.recipe;
}

// Remove caracteres de controle do ZPL para não quebrar o comando.
function clean(text: string): string {
  return (text ?? "")
    .replace(/[\^~\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function oneLabel(l: LabelInput): string {
  const cliente = clean(l.client) || "Cliente";
  const dia = weekDayLabel(l.dayOfWeek);
  const refeicao = l.mealLabel?.trim() || mealTypeLabel(l.mealType);
  // Composição do dia: cada receita (com gramatura) em uma linha (\& = quebra no ^FB)
  const linhas = l.composition.map((c) => clean(compositionLine(c))).filter(Boolean);
  const comp = linhas.join("\\&") || "-";
  const b = productionBatch(l.producedAt);

  return [
    "^XA",
    "^CI28", // UTF-8 (acentos)
    `^PW${WIDTH}`,
    `^LL${HEIGHT}`,
    "^LH0,0",
    // Nome do cliente
    `^FO24,18^A0N,26,26^FDNome do cliente:^FS`,
    `^FO24,48^A0N,46,46^FB${WIDTH - 48},2,0,L^FD${cliente}^FS`,
    // Divisória
    `^FO24,150^GB${WIDTH - 48},2,2^FS`,
    // Composição do dia (receitas + gramatura dos ingredientes)
    `^FO24,162^A0N,26,26^FDComposição do dia:^FS`,
    `^FO24,194^A0N,28,28^FB${WIDTH - 48},7,6,L^FD${comp}^FS`,
    // Fabricação / validade / lote
    `^FO24,420^GB${WIDTH - 48},2,2^FS`,
    `^FO24,430^A0N,24,24^FDFab: ${b.fabLabel}   Val: ${b.validadeLabel} (${b.dias} dias)^FS`,
    `^FO24,456^A0N,24,24^FDLote: ${b.lote}^FS`,
    // Dia da semana (destaque) + refeição
    `^FO420,430^A0N,50,50^FB${WIDTH - 444},1,0,R^FD${dia}^FS`,
    `^FO420,484^A0N,26,26^FB${WIDTH - 444},1,0,R^FD${refeicao}^FS`,
    "^XZ",
  ].join("\n");
}

export function labelsToZpl(labels: LabelInput[]): string {
  return labels.map(oneLabel).join("\n");
}
