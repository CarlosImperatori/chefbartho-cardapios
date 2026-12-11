import { requireArea } from "@/lib/permissions";
import { PageHeader, Card, Badge, Button } from "@/components/ui";
import { isChatproConfigured, isWabaConfigured, isEmailConfigured } from "@/lib/notify";
import { getChatproConfig, getWabaConfig, hasAnthropicKey } from "@/lib/settings";
import { saveChatproConfig, saveWabaConfig, saveAnthropicKey } from "./actions";
import TestWhatsApp from "./TestWhatsApp";

export default async function IntegracoesPage() {
  await requireArea("integracoes");
  const chatpro = await isChatproConfigured();
  const waba = await isWabaConfigured();
  const email = isEmailConfigured();
  const cfg = await getChatproConfig();
  const wabaCfg = await getWabaConfig();
  const aiConfigured = await hasAnthropicKey();
  const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";

  return (
    <div>
      <PageHeader
        title="Integrações"
        description="Envio do link de aprovação ao cliente por WhatsApp e e-mail."
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* WhatsApp — ChatPro */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">WhatsApp — ChatPro</h2>
            {chatpro ? (
              <Badge color="green">Configurado</Badge>
            ) : (
              <Badge color="red">Não configurado</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 mb-3">
            Cole a URL e o token da sua instância ChatPro (no painel do ChatPro).
          </p>

          <form action={saveChatproConfig} className="space-y-2">
            <div>
              <label className="block text-sm font-medium mb-1">URL da instância (API)</label>
              <input
                name="baseUrl"
                defaultValue={cfg.baseUrl}
                placeholder="https://v5.chatpro.com.br/SUA-INSTANCIA/api/v1"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Token</label>
              <input
                name="token"
                type="password"
                placeholder={cfg.token ? "•••••••• (deixe em branco p/ manter)" : "token da instância"}
                className={inputCls}
              />
            </div>
            <Button type="submit">Salvar conexão</Button>
          </form>

          <TestWhatsApp />
        </Card>

        {/* WhatsApp — API oficial (Cloud API / Meta) */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">WhatsApp — API oficial (Meta)</h2>
            {waba ? (
              <Badge color="green">Configurado</Badge>
            ) : (
              <Badge color="red">Não configurado</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 mb-3">
            WhatsApp Cloud API (Meta). Informe o <strong>Phone Number ID</strong> e um{" "}
            <strong>token</strong> (System User) do seu WABA. Enviando pelo mesmo número
            do Atendimento, a mensagem aparece na conversa do cliente.
          </p>
          <form action={saveWabaConfig} className="space-y-2">
            <div>
              <label className="block text-sm font-medium mb-1">Phone Number ID</label>
              <input
                name="phoneNumberId"
                defaultValue={wabaCfg.phoneNumberId}
                placeholder="ex.: 123456789012345"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Token (System User)</label>
              <input
                name="token"
                type="password"
                placeholder={wabaCfg.token ? "•••••••• (deixe em branco p/ manter)" : "EAAG..."}
                className={inputCls}
              />
            </div>
            <Button type="submit">Salvar conexão</Button>
          </form>
          <p className="text-xs text-slate-400 mt-2">
            Obs.: texto livre só é aceito dentro da janela de 24h do cliente; fora
            disso a Meta exige um template aprovado.
          </p>
        </Card>

        {/* E-mail — SMTP */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">E-mail (SMTP)</h2>
            {email ? (
              <Badge color="green">Configurado</Badge>
            ) : (
              <Badge color="red">Não configurado</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 mb-2">
            Alternativa para enviar o link do cardápio por e-mail.
          </p>
          <div className="text-sm text-slate-500">
            Defina <code className="bg-slate-100 px-1 rounded">SMTP_HOST</code>,{" "}
            <code className="bg-slate-100 px-1 rounded">SMTP_USER</code>,{" "}
            <code className="bg-slate-100 px-1 rounded">SMTP_PASS</code> e{" "}
            <code className="bg-slate-100 px-1 rounded">SMTP_FROM</code>.
          </div>
        </Card>

        {/* IA — leitura de dieta (Claude) */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">IA — leitura de dieta (Claude)</h2>
            {aiConfigured ? (
              <Badge color="green">Configurado</Badge>
            ) : (
              <Badge color="red">Não configurado</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 mb-3">
            Permite ler o PDF, a foto ou o texto da dieta e gerar o cardápio
            automaticamente (almoço/jantar, gramaturas e substituições). Cole a
            chave da API da Anthropic (console.anthropic.com).
          </p>
          <form action={saveAnthropicKey} className="space-y-2">
            <div>
              <label className="block text-sm font-medium mb-1">Chave da API (Anthropic)</label>
              <input
                name="anthropicKey"
                type="password"
                placeholder={aiConfigured ? "•••••••• (deixe em branco p/ manter)" : "sk-ant-..."}
                className={inputCls}
              />
            </div>
            <Button type="submit">Salvar chave</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
