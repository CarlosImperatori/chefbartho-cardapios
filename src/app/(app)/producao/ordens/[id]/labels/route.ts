import { requireArea } from "@/lib/permissions";
import { buildLabels } from "@/lib/labels";

// GET /producao/ordens/{id}/labels?tipo=manual&fmt=epl -> baixa o arquivo de
// etiquetas (uma por etiqueta: cliente, composição com gramatura, dia).
// fmt=epl (padrão) para a Zebra ZT230 em modo EPL; fmt=zpl para modo ZPL.
export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await requireArea("producao_ordens");
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const tipo = url.searchParams.get("tipo");
  const fmt = url.searchParams.get("fmt") === "zpl" ? "zpl" : "epl";
  const kind = tipo === "manual" ? "order" : "menu";

  const built = await buildLabels(kind, id);
  if (!built) return new Response("not found", { status: 404 });

  const slug =
    built.clientName
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .toLowerCase()
      .replace(/^-+|-+$/g, "") || "cardapio";

  const body = fmt === "zpl" ? built.zpl : built.epl;
  // octet-stream: força o download como arquivo (evita o navegador tratar como mídia).
  return new Response(body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="etiquetas-${slug}.${fmt}"`,
    },
  });
}
