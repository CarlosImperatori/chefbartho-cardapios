import "server-only";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";

// Tipos de arquivo aceitos para anexos (comprovantes, cardápios recebidos).
export const ALLOWED_UPLOAD = new Map<string, string>([
  ["application/pdf", "pdf"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Grava um upload no diretório persistente (UPLOADS_DIR) e devolve a chave
// relativa a ser servida por /api/files/<chave>.
export async function saveUpload(
  subdir: string,
  prefix: string,
  file: unknown,
): Promise<{ key: string } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Selecione um arquivo." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "Arquivo muito grande (máx. 10 MB)." };
  }
  const ext = ALLOWED_UPLOAD.get(file.type);
  if (!ext) {
    return { error: "Formato inválido. Aceitos: PDF, JPG, PNG, WEBP." };
  }
  const baseDir = process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
  const dir = path.join(baseDir, subdir);
  await mkdir(dir, { recursive: true });
  const fileName = `${prefix}-${randomBytes(6).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, fileName), Buffer.from(await file.arrayBuffer()));
  return { key: `${subdir}/${fileName}` };
}
