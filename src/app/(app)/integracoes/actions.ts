"use server";

import { requireArea } from "@/lib/permissions";
import { sendWhatsApp } from "@/lib/notify";
import { setChatproConfig, setWabaConfig, setAnthropicKey } from "@/lib/settings";
import { revalidatePath } from "next/cache";

export interface TestState {
  ok?: string;
  error?: string;
}

// Salva a URL e o token do ChatPro (direto no sistema, sem mexer no servidor).
export async function saveChatproConfig(formData: FormData) {
  await requireArea("integracoes");
  const baseUrl = String(formData.get("baseUrl") ?? "").trim();
  const token = String(formData.get("token") ?? "").trim();
  await setChatproConfig(baseUrl, token);
  revalidatePath("/integracoes");
}

// Salva a configuração do WhatsApp OFICIAL (Cloud API / Meta).
export async function saveWabaConfig(formData: FormData) {
  await requireArea("integracoes");
  const phoneNumberId = String(formData.get("phoneNumberId") ?? "").trim();
  const token = String(formData.get("token") ?? "").trim();
  await setWabaConfig(phoneNumberId, token);
  revalidatePath("/integracoes");
}

// Salva a chave da API do Claude (usada para ler PDF/foto/texto da dieta).
export async function saveAnthropicKey(formData: FormData) {
  await requireArea("integracoes");
  const key = String(formData.get("anthropicKey") ?? "").trim();
  await setAnthropicKey(key);
  revalidatePath("/integracoes");
}

// Envia uma mensagem de teste pelo ChatPro para validar a configuração.
export async function sendTestWhatsApp(
  _prev: TestState,
  formData: FormData,
): Promise<TestState> {
  await requireArea("integracoes");
  const phone = String(formData.get("phone") ?? "").trim();
  if (!phone) return { error: "Informe um número de WhatsApp." };
  try {
    await sendWhatsApp(
      phone,
      "✅ Teste da *Chef Barthô* — integração com o WhatsApp funcionando!",
    );
    return { ok: "Mensagem de teste enviada! Confira o WhatsApp." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha no envio." };
  }
}
