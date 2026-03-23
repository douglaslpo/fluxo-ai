# Fluxo AI Bridge (Paperclip plugin)

Plugin de exemplo para a plataforma **Fluxo AI**: expõe uma **ferramenta de agente** que envia `POST` para a API Fluxo (`/v1/agents/tasks/{task_id}/runs`) com `X-Fluxo-Callback-Key` e, opcionalmente, assinatura HMAC.

## Requisitos no Paperclip

- Capability `http.outbound`
- Capability `agent.tools.register`

## Build

Na raiz do repositório Paperclip:

```bash
pnpm install
pnpm --filter @paperclipai/plugin-fluxo-ai-bridge build
```

Instale o plugin na instância (UI Paperclip → Plugins → install from local path) apontando para esta pasta, ou use o fluxo de desenvolvimento do Paperclip.

No monorepo **Fluxo AI**, os apps **web-next** (`/agentes`) e **admin-web** (seção Integração Paperclip) geram um **JSON de exemplo** da config (passo 4) com `fluxoApiBase` + `callbackApiKey` preenchidos a partir do formulário local e oferecem **Copiar cURL** / **Copiar JSON**.

## Configuração (instância)

| Campo | Descrição |
|--------|-----------|
| `fluxoApiBase` | Base da API Fluxo, ex.: `http://127.0.0.1:8000` (sem barra final) |
| `callbackApiKey` | Mesmo valor de `FLUXO_PAPERCLIP_CALLBACK_API_KEY` na API Fluxo |
| `hmacSecret` | Opcional; mesmo valor de `FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET` |
| `callbackMaxRetries` | Opcional; tentativas extras após 502/503/504 (default `3`, máx. `8`) |
| `callbackRetryBaseMs` | Opcional; base do backoff exponencial em ms (default `250`) |
| `autoCallbackOnQueued` | Opcional; se `true`, em `heartbeat.run.queued` com `fluxoAi.taskId` envia automaticamente callback `status: running` (idempotência `pc-autoq:{runId}:{taskId}:running`). Default `false`. Exige `callbackApiKey`. |

## Eventos (observabilidade)

O worker assina `heartbeat.run.queued` e registra no log do plugin (útil para depurar wakeup/dispatch).

Quando o wakeup veio da **API Fluxo** (`payload.fluxoAi` no POST `/agents/:id/wakeup`), o Paperclip inclui no evento um resumo **`payload.fluxoAi`**: `taskId`, `correlationId`, `tenantId`, `agentKey`, `taskType` (campos presentes no wakeup). O log do plugin sugere parâmetros para a tool **`report-run-to-fluxo`**. Com **`autoCallbackOnQueued: true`**, o plugin também envia um callback **`running`** ao enfileirar (idempotente por `runId`+`taskId`). Caso contrário, use a tool ou HTTP manual; retries em 502/503/504 aplicam-se a ambos.

## Ferramenta do agente

**`report-run-to-fluxo`** — parâmetros:

- `taskId` (string, UUID da task Fluxo, ex. vindo de `payload.fluxoAi.taskId` no wakeup)
- `status`: `running` \| `completed` \| `failed`
- `costUsd` (number, default 0)
- `output` (object, default {})
- `idempotencyKey` (string opcional, máx. 200 caracteres): valor do header `X-Fluxo-Idempotency-Key`. Se omitido, o worker usa `pc:{runId}:{taskId}:{status}` (idempotência alinhada à API Fluxo).
- `correlationId` (string opcional, máx. 128 caracteres): header `X-Fluxo-Correlation-Id` — use `payload.fluxoAi.correlationId` do wakeup quando disponível.

## Comportamento com `autoCallbackOnQueued`

A chave de idempotência é **`pc-autoq:{heartbeatRunId}:{taskId}:running`**, distinta da tool (`pc:{runId}:...`). Isso evita **409** se o agente enviar outro `running` com `output` diferente, mas pode existir **mais de um** `agent_runs` com status `running` para a mesma task. Para um único `running`, desative o auto e use só a tool, ou faça o agente reportar `completed` / `failed` sem repetir `running`.

## Documentação relacionada

- Monorepo Fluxo: `docs/integrations/paperclip-fluxo-callback.md`
- **Leitura da API Fluxo** (projeção, AR/AP, cenários) para tools HTTP: `docs/integrations/paperclip-fluxo-read-apis.md`
- **Conciliação bancária (tools dedicadas):** pacote irmão `../plugin-fluxo-reconciliation` + `docs/integrations/paperclip-conciliacao-tools.md`
- **Copiloto tesouraria (leitura caixa/projeção):** `../plugin-fluxo-treasury-read` — use com `treasury-ai-copilot` e combine com esta bridge para callbacks
- Contratos: `services/paperclip-integration/README.md`
