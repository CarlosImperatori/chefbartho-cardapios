import { requireUser } from "@/lib/auth";
import { readFile } from "fs/promises";
import path from "path";

const TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

// Serve arquivos enviados (cardápios recebidos) a partir do diretório persistente.
// Protegido por login (apenas a equipe vê os anexos).
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  await requireUser();
  const { path: parts } = await ctx.params;

  // Bloqueia path traversal
  const safe = parts.filter((p) => p && p !== ".." && !p.includes("\\") && !p.includes("/"));
  if (safe.length !== parts.length || safe.length === 0) {
    return new Response("not found", { status: 404 });
  }

  const baseDir = process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
  const filePath = path.join(baseDir, ...safe);

  // Garante que o caminho final está dentro do baseDir
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(path.resolve(baseDir))) {
    return new Response("not found", { status: 404 });
  }

  try {
    const data = await readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("not found", { status: 404 });
  }
}
