import "server-only";

import nodemailer from "nodemailer";
import { normalizePhone } from "@/lib/contact";
import { getChatproConfig, getWabaConfig } from "@/lib/settings";

export { normalizePhone };

// Envio de notificações: WhatsApp (oficial via Cloud API OU não oficial via
// ChatPro) e e-mail (SMTP). Configurado pelo painel (Integrações) ou pelo .env.

export async function isChatproConfigured(): Promise<boolean> {
  const { baseUrl, token } = await getChatproConfig();
  return !!(baseUrl && token);
}

export async function isWabaConfigured(): Promise<boolean> {
  const { phoneNumberId, token } = await getWabaConfig();
  return !!(phoneNumberId && token);
}

export function isEmailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendWhatsApp(phone: string, message: string): Promise<void> {
  const { baseUrl, token } = await getChatproConfig();
  if (!baseUrl || !token) {
    throw new Error("ChatPro não configurado: preencha a URL e o token em Integrações.");
  }
  const number = normalizePhone(phone);
  if (!number) throw new Error("Cliente sem telefone válido para WhatsApp.");

  const base = baseUrl.replace(/\/$/, "");
  const res = await fetch(`${base}/send_message`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token,
    },
    body: JSON.stringify({ number, message }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`ChatPro (${res.status}): ${txt.slice(0, 200)}`);
  }
}

// WhatsApp OFICIAL (Cloud API / Meta). Texto livre só funciona dentro da janela
// de 24h do cliente; fora dela a Meta exige um template aprovado.
export async function sendWhatsAppCloud(phone: string, message: string): Promise<void> {
  const { phoneNumberId, token } = await getWabaConfig();
  if (!phoneNumberId || !token) {
    throw new Error(
      "WhatsApp oficial (Cloud API) não configurado: preencha o Phone Number ID e o token em Integrações.",
    );
  }
  const number = normalizePhone(phone);
  if (!number) throw new Error("Cliente sem telefone válido para WhatsApp.");

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: number,
        type: "text",
        text: { preview_url: true, body: message },
      }),
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`WhatsApp oficial (${res.status}): ${txt.slice(0, 300)}`);
  }
}

// Envia por WhatsApp escolhendo o canal: "oficial" (Cloud API) ou "naooficial"
// (ChatPro).
export async function sendWhatsAppVia(
  channel: string,
  phone: string,
  message: string,
): Promise<void> {
  if (channel === "oficial") return sendWhatsAppCloud(phone, message);
  return sendWhatsApp(phone, message);
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  if (!isEmailConfigured()) {
    throw new Error("E-mail não configurado: defina SMTP_HOST, SMTP_USER e SMTP_PASS no .env.");
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
    to: input.to,
    subject: input.subject,
    html: input.html,
  });
}
