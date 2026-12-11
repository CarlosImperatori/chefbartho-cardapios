# MarmitaFit — Sistema de Cardápios (Marmitaria Fit Food)

Sistema web para geração de cardápios, precificação e produção da Marmitaria Fit Food.

## Deploy na nuvem (Render) — passo a passo

O projeto já está pronto para publicar na **Render** (Next.js nativo + disco persistente,
sem Docker). O banco (SQLite) e os uploads ficam no disco em `/data`.

**1. Subir o código no GitHub**
- Crie uma conta no GitHub e um repositório vazio (privado).
- No projeto: `git remote add origin <URL-do-repo>` e `git push -u origin main`.

**2. Criar o serviço na Render**
- Em https://dashboard.render.com → **New → Blueprint** → conecte o repositório.
- A Render lê o `render.yaml` e cria o serviço com o disco em `/data` (plano *Starter*, com disco persistente).

**3. Preencher as variáveis de ambiente** (aba *Environment* do serviço):
- `APP_URL` = a URL pública do serviço (ex.: `https://marmitafit.onrender.com`)
- `ADMIN_EMAIL` e `ADMIN_PASSWORD` (senha forte do primeiro acesso)
- `PAGARME_SECRET_KEY`, `PAGARME_WEBHOOK_SECRET`
- `BLING_CLIENT_ID`, `BLING_CLIENT_SECRET`
- `CHATPRO_BASE_URL`, `CHATPRO_TOKEN`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- (`DATABASE_URL` e `UPLOADS_DIR` já vêm do `render.yaml`.)

**4. Configurar os webhooks/redirects com a URL pública**
- **Pagar.me** → cadastrar webhook: `{APP_URL}/api/webhooks/pagarme` (com `?secret=` = `PAGARME_WEBHOOK_SECRET`).
- **Bling** → no app OAuth, Redirect URI: `{APP_URL}/api/bling/callback`. Depois, em `/integracoes`, clicar **Conectar com o Bling**.

A cada `git push`, a Render reaplica as migrações (`prisma migrate deploy`) e republica.

## Stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Prisma 7** + **SQLite** (arquivo em disco persistente; serve para dev e produção)
- **Tailwind CSS 4**
- Autenticação própria por sessão (cookie httpOnly), perfis **ADMIN** e **ATENDENTE**

## Como rodar (desenvolvimento)

```bash
npm install
npm run db:generate     # gera o cliente Prisma
npm run db:migrate      # cria/atualiza o banco
npm run db:seed         # dados de exemplo + usuário admin
npm run dev             # http://localhost:3000
```

**Login inicial:** `admin@marmitariafitfood.com.br` / senha `admin123`
(troque a senha em Usuários após o primeiro acesso).

Scripts úteis:
- `npm run db:studio` — abre o Prisma Studio para inspecionar o banco
- `npm run db:seed` — repõe os dados de exemplo (idempotente)

## O que já está pronto (Fase 1 — Núcleo)

| Recurso | Onde |
|---|---|
| Login + perfis (admin/atendente) | `/login`, `/usuarios` |
| Ingredientes + precificação (R$/kg, fator de cocção, margem, glúten/lactose) | `/ingredientes` |
| Produto → subproduto (preparações) com custo/preço automático | `/preparacoes` |
| Clientes + restrições (celíaco, sem lactose, ingredientes restritos) | `/clientes` |
| Geração de cardápio (14/28/42, almoço/jantar/ambos, dom–sáb, variedade, filtros de dieta) | `/cardapios/novo` |
| Salvar o cardápio recebido do cliente (texto) | campo no cardápio |
| Data de entrega (definida pelo atendente, não editável pelo cliente) | tela do cardápio |
| Aprovar / reprovar / regenerar cardápio | tela do cardápio |
| Relação de produção por período (somando dietas aprovadas) | `/producao` |

### Premissas do cálculo (ajustáveis)

- **Fator de cocção** = kg crus para render 1 kg pronto (ex.: carne que perde 30% → 1,43).
- **Cardápio** = grade semanal (dom–sáb) de rotação. A **quantidade** (14/28/42) é o total de
  marmitas; o preço total = preço médio por marmita × quantidade.
- **Produção** = média por marmita × quantidade, somada entre as dietas aprovadas no período
  (por data de entrega), com conversão para kg crus a comprar (via fator de cocção).

## Fase 2 — Pagamentos (CONCLUÍDA)

Na tela do cardápio (após **Aprovar**), seção **Pagamento** com cálculo ao vivo:
- Formas: PIX (5% desconto), VA, VR, débito, crédito (sem desconto)
- **Sinal de 20%** obrigatório na 1ª compra (PIX ou cartão), abatido na entrega
- **100% antecipado** → sem cobrança na entrega
- Crédito até 3x sem juros (parcelamento da parte paga online)
- Regras em `src/lib/payment.ts`; modelo `Payment` no banco

## Fase 3 — Integrações (EM ANDAMENTO)

Já feito:
- **Link público do cliente** (`/aprovar/[token]`, sem login): cardápio em modo leitura,
  escolha de 14/28/42 com preço ao vivo, **aprovar / reprovar / solicitar alteração**.
  A data de entrega é somente leitura (não editável pelo cliente). A mensagem do cliente
  aparece para o atendente, que também copia/abre o link na tela do cardápio.

Feito também — **Pagar.me (Stone): PIX (QR Code) e link de cartão até 3x + webhook**:
- Na tela do cardápio aprovado, após salvar o pagamento, botão **Gerar cobrança**:
  - sinal/total via **PIX** → QR Code + copia-e-cola, ou via **cartão** → link de checkout (até 3x sem juros)
- A cobrança e o status aparecem também na página pública do cliente
- **Confirmação automática** via webhook `POST /api/webhooks/pagarme` → marca `SINAL_PAGO`/`PAGO`
  e desmarca a 1ª compra do cliente
- **Para ativar:** preencha `PAGARME_SECRET_KEY` no `.env` (use `sk_test_...` no sandbox),
  reinicie o `dev`, e cadastre a URL do webhook no painel Pagar.me:
  `{APP_URL}/api/webhooks/pagarme` (opcionalmente com `?secret=` = `PAGARME_WEBHOOK_SECRET`).

Feito também — **Bling (pedido de venda, API v3 + OAuth 2.0)**:
- Página **Integrações** (`/integracoes`): conectar/desconectar Bling, status das integrações
- Botão **Gerar pedido no Bling** no cardápio aprovado → cria o pedido de venda e salva o número
- Tokens OAuth persistidos com **refresh automático** (tabela `IntegrationToken`)
- **Para ativar:** crie um app em developer.bling.com.br, cadastre o Redirect URI
  `{APP_URL}/api/bling/callback`, preencha `BLING_CLIENT_ID`/`BLING_CLIENT_SECRET` no `.env`,
  reinicie, e clique em **Conectar com o Bling** em Integrações.

Feito também — **Envio do link (WhatsApp via ChatPro + e-mail via SMTP)**:
- Botões **Enviar por WhatsApp** e **Enviar por e-mail** na seção do link do cardápio
  (desabilitam se o cliente não tiver telefone/e-mail); ao enviar, marca o cardápio como **Enviado**
- **Para ativar:** WhatsApp → `CHATPRO_BASE_URL` e `CHATPRO_TOKEN`; E-mail → `SMTP_HOST/PORT/USER/PASS/FROM` no `.env`

Feito também — **Upload de PDF/foto do cardápio recebido**:
- Na tela do cardápio, anexe o PDF/JPG/PNG enviado pelo cliente; imagens aparecem como
  miniatura e PDFs como link. Arquivos em `public/uploads/menus/` (gitignored).
- **Produção:** o `public/uploads` local é efêmero em hosts serverless — ao publicar, troque
  por armazenamento de objetos (S3, Supabase Storage, etc.).

✅ **Fase 3 concluída.** Restam apenas configurações de produção (Postgres + chaves no `.env`
do ambiente de deploy) e os ajustes opcionais abaixo.

> Após mudar o `schema.prisma`: rode `npm run db:migrate` **e** `npm run db:generate`, depois
> reinicie o `npm run dev` (o servidor não recarrega o cliente Prisma gerado sozinho).

## Observações

- Em telas estreitas (celular) o menu lateral fica oculto; uma navegação superior para
  mobile entra como melhoria. O alvo atual é uso em computador (largura ≥ 768px).
- Para produção: trocar o datasource do Prisma para PostgreSQL e usar variáveis de ambiente
  para segredos (chaves das integrações).
