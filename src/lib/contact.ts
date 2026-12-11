// Utilitários de contato (sem dependência de servidor — uso livre).

// Normaliza telefone para apenas dígitos com DDI 55 (Brasil).
export function normalizePhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") ? digits : `55${digits}`;
}

// Monta o link wa.me para abrir uma conversa no WhatsApp (com texto opcional).
// Retorna null se não houver telefone.
export function waMeLink(
  phone: string | null | undefined,
  text?: string,
): string | null {
  const number = normalizePhone(phone);
  if (!number) return null;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${number}${q}`;
}
