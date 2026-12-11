// Geração de etiquetas EPL2 (Eltron) para Zebra ZT230 em modo EPL.
// Etiqueta 100 mm x 70 mm a 203 dpi (8 dots/mm): 800 x 560 dots.
// Uma etiqueta por chamada (comando P1). O EPL não faz quebra de linha
// automática nem UTF-8, então quebramos o texto e removemos acentos aqui.

import { mealTypeLabel, weekDayLabel } from "@/lib/constants";
import { productionBatch, compositionLine, type LabelInput } from "@/lib/zpl";

const DPMM = 8; // 203 dpi. Use 12 para 300 dpi.
const WIDTH = 100 * DPMM; // 800
const HEIGHT = 70 * DPMM; // 560
const GAP = 24; // espaço entre etiquetas (~3 mm)
const MARGIN = 20;

// Largura/altura base de cada fonte EPL (dots) — para quebra e alinhamento.
const FONT_W: Record<number, number> = { 1: 8, 2: 10, 3: 12, 4: 14, 5: 34 };
const FONT_H: Record<number, number> = { 1: 12, 2: 16, 3: 20, 4: 24, 5: 48 };

// EPL trabalha em ASCII: remove acentos e caracteres fora do padrão, e aspas
// (que encerrariam o comando A).
function ascii(text: string): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/["`]/g, "'")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textCmd(
  x: number,
  y: number,
  font: number,
  hmult: number,
  vmult: number,
  data: string,
): string {
  return `A${Math.round(x)},${Math.round(y)},0,${font},${hmult},${vmult},N,"${ascii(data)}"`;
}

// Linha/retângulo preenchido (divisória).
function line(x: number, y: number, w: number, h: number): string {
  return `LO${Math.round(x)},${Math.round(y)},${Math.round(w)},${Math.round(h)}`;
}

function maxCharsFor(font: number, hmult: number, avail: number): number {
  const adv = FONT_W[font] * hmult + 2;
  return Math.max(4, Math.floor(avail / adv));
}

// Quebra o texto em linhas com no máximo `maxChars` caracteres (por palavra).
function wrap(text: string, maxChars: number): string[] {
  const words = ascii(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
    while (cur.length > maxChars) {
      lines.push(cur.slice(0, maxChars));
      cur = cur.slice(maxChars);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function oneLabel(l: LabelInput): string {
  const avail = WIDTH - 2 * MARGIN;
  const cmds: string[] = ["N", `q${WIDTH}`, `Q${HEIGHT},${GAP}`];

  // Nome do cliente
  cmds.push(textCmd(MARGIN, 16, 2, 1, 1, "Nome do cliente:"));
  const nameLines = wrap(l.client || "Cliente", maxCharsFor(4, 1, avail)).slice(0, 2);
  let y = 42;
  for (const ln of nameLines) {
    cmds.push(textCmd(MARGIN, y, 4, 1, 1, ln));
    y += FONT_H[4] + 4;
  }

  // Divisória + composição do dia
  cmds.push(line(MARGIN, 118, avail, 3));
  cmds.push(textCmd(MARGIN, 126, 2, 1, 1, "Composicao do dia:"));
  y = 152;
  const compMax = maxCharsFor(3, 1, avail);
  const bottomComp = 362;
  outer: for (const c of l.composition) {
    for (const ln of wrap(compositionLine(c), compMax)) {
      if (y + FONT_H[3] > bottomComp) break outer;
      cmds.push(textCmd(MARGIN, y, 3, 1, 1, ln));
      y += FONT_H[3] + 2;
    }
  }

  // Rodapé: fabricação / validade / lote
  const b = productionBatch(l.producedAt);
  cmds.push(line(MARGIN, 372, avail, 3));
  cmds.push(textCmd(MARGIN, 380, 2, 1, 1, `Fab: ${b.fabLabel}  Val: ${b.validadeLabel}`));
  cmds.push(textCmd(MARGIN, 402, 2, 1, 1, `Validade ${b.dias} dias   Lote: ${b.lote}`));

  // Dia da semana (destaque, base esquerda) e refeição (base direita)
  const dia = ascii(weekDayLabel(l.dayOfWeek)).toUpperCase();
  cmds.push(textCmd(MARGIN, 430, 4, 2, 2, dia));
  const ref = ascii(l.mealLabel?.trim() || mealTypeLabel(l.mealType));
  const refAdv = FONT_W[3] + 2;
  const refX = Math.max(MARGIN, WIDTH - MARGIN - ref.length * refAdv);
  cmds.push(textCmd(refX, 442, 3, 1, 1, ref));

  cmds.push("P1");
  return cmds.join("\r\n");
}

export function labelsToEpl(labels: LabelInput[]): string {
  // Cada etiqueta é um bloco EPL independente (uma por etiqueta física).
  return labels.map(oneLabel).join("\r\n") + "\r\n";
}
