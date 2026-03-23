# Paperclip ↔ Fluxo AI (ponte)

Este diretório é o **ponteiro de documentação** para o plugin Paperclip que envia callbacks de run para a API Fluxo.

## Implementação

- **Código do plugin (callback runs):** `paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge`
- **Plugin conciliação (tools API Fluxo):** `paperclip/packages/plugins/examples/plugin-fluxo-reconciliation`
- **Contrato HTTP / HMAC:** `docs/integrations/paperclip-fluxo-callback.md`
- **Endpoints e env vars da API Fluxo:** `services/paperclip-integration/README.md`
- **Conciliação / tools:** `docs/integrations/paperclip-conciliacao-tools.md`

## Fluxo resumido

1. API Fluxo: `POST /v1/agents/tasks` → `POST /v1/agents/tasks/{id}/dispatch` (wakeup no Paperclip).
2. Agente no Paperclip usa a tool `report-run-to-fluxo` (ou HTTP manual) → `POST /v1/agents/tasks/{id}/runs` na Fluxo (a tool envia `X-Fluxo-Idempotency-Key` para retries seguros).
3. Antes de produção: `GET {FLUXO_API_BASE}/health/db` → `agent_run_idempotency_table` deve ser `true` (senão plugin pode receber 503 até migrar o Postgres).
4. Use `payload.fluxoAi.correlationId` no tool `report-run-to-fluxo` (parâmetro `correlationId`) para alinhar com o dispatch; o worker faz retry exponencial em erros transitórios da API.
5. O Paperclip emite **`heartbeat.run.queued`** com **`payload.fluxoAi`** resumido após wakeup da Fluxo — o plugin loga e sugere parâmetros da tool.
6. Opcional: `autoCallbackOnQueued: true` na instância do plugin para enviar **`running`** à API Fluxo ao enfileirar (idempotência `pc-autoq:{runId}:{taskId}:running`).

## Operar no admin

No painel `apps/admin-web`, seção **Integração Paperclip ↔ Fluxo (E2E)** — geração do JSON (passo 4) e botões **Copiar cURL** / **Copiar JSON**.

## Operar no cliente (tenant)

`apps/web-next` em **`/agentes`** (header em todas as páginas) — também gera o JSON de config do plugin (passo 4).

## Sessão compartilhada (`fluxoai_last_agent_task_id`)

Criar task na home do web-next ou na seção de integração do admin grava o UUID em `sessionStorage`; abrir `/agentes` ou o admin pré-preenche o campo para dispatch/callback.
