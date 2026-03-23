---
name: paperclip-consumo-integracao
description: Define como consumir o Paperclip via integração API e handoff de tarefas. Use quando mapear endpoints, criar fluxo de task/run, retrieval context e auditoria entre plataforma e Paperclip.
---

# Consumo e Integração Paperclip

## Objetivo

Padronizar a integração entre a plataforma Fluxo AI e o Paperclip para orquestração de agentes.

## Fluxo recomendado de integração

1. Plataforma cria contexto de execução:
   - tenant
   - microárea
   - query de retrieval
2. Plataforma cria task:
   - `POST /v1/agents/tasks`
3. Plataforma dispara o agente no Paperclip (wakeup):
   - `POST /v1/agents/tasks/{task_id}/dispatch`
   - Configurar `FLUXO_PAPERCLIP_API_BASE_URL` (ex.: `http://127.0.0.1:3101/api`) e `FLUXO_PAPERCLIP_AGENT_ID` (UUID do agente no Paperclip), ou enviar `paperclip_agent_id` no body.
   - Em modo autenticado, usar `FLUXO_PAPERCLIP_AGENT_JWT` (Bearer) ou API key do agente.
   - **Correlation:** header `X-Fluxo-Correlation-Id` ou body `correlationId`; propagado em `payload.fluxoAi.correlationId` no wakeup, header ao Paperclip e de volta na resposta (`correlation_id`). Reenviar no callback `POST .../runs` para auditoria.
4. Executor/adapter atualiza progresso:
   - `POST /v1/agents/tasks/{task_id}/runs`
   - Autenticação: sessão Fluxo (`Bearer` login) **ou** `FLUXO_PAPERCLIP_CALLBACK_API_KEY` em `X-Fluxo-Callback-Key` / `Authorization: Bearer <key>` (recomendado para integração máquina-a-máquina).
   - Reforço opcional: `FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET` + `X-Fluxo-Timestamp` / `X-Fluxo-Signature` (ver `docs/integrations/paperclip-fluxo-callback.md`).
   - Idempotência opcional: `X-Fluxo-Idempotency-Key` — replay seguro (header `X-Fluxo-Idempotent-Replay: true`); conflito de corpo → 409. Plugin `report-run-to-fluxo` envia chave padrão `pc:{runId}:{taskId}:{status}`.
   - **Banco:** aplicar `002_agent_run_idempotency.sql` (ou `infra/docker/postgres/apply-002-agent-run-idempotency.ps1`) em Postgres da API se o volume for antigo; senão callback com idempotência → 503.
5. Painéis consultam operação:
   - tasks: `GET /v1/tenants/{tenant_id}/agents/tasks`
   - runs: `GET /v1/tenants/{tenant_id}/agents/runs`
   - custo: `GET /v1/tenants/{tenant_id}/agents/cost-summary`
6. Saúde do banco (migração idempotência): `GET /health/db` na API Fluxo (`agent_run_idempotency_table`). Script: `services/paperclip-integration/smoke-fluxo-api.ps1`.
7. **Paperclip:** após wakeup com `payload.fluxoAi`, o live event `heartbeat.run.queued` inclui `payload.fluxoAi` resumido — use no plugin `plugin-fluxo-ai-bridge` (logs + tool `report-run-to-fluxo` com `taskId` / `correlationId`).

## Roteamento de modelos

1. Buscar recomendado:
   - `GET /v1/tenants/{tenant_id}/llm-providers/recommended`
2. Buscar cadeia de fallback:
   - `GET /v1/tenants/{tenant_id}/llm-providers/fallback-chain`
3. No handoff, enviar provider/model quando necessário; caso ausente, usar seleção automática.

## Regras de governança

- Sempre registrar auditoria em criação/atualização de tasks e runs.
- Aplicar RBAC por ação (`agents:manage`, `playbooks:use`, etc).
- Não acoplar integração a um único setor; usar `sector`, `market_segment` e `micro_area` como configuração.

## Padrão de custos

- Exibição operacional em `R$` como padrão.
- Manter `USD` apenas para rastreabilidade técnica.

## Plugin Paperclip (`report-run-to-fluxo`)

- Pacote: `paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge`
- Build: `pnpm --filter @paperclipai/plugin-fluxo-ai-bridge build` (a partir da raiz do repo Paperclip)
- Configurar `fluxoApiBase` + `callbackApiKey` (+ `hmacSecret` opcional; `callbackMaxRetries` / `callbackRetryBaseMs`; opcional `autoCallbackOnQueued: true` para callback `running` no `heartbeat.run.queued`) na instância do plugin
- Painel operacional: `apps/admin-web` → seção **Integração Paperclip ↔ Fluxo (E2E)** (inclui **JSON de config do plugin**, passo 4)
- App cliente (tenant): `apps/web-next` → rota **`/agentes`** (mesmo fluxo + **JSON do plugin**, passo 4 + botões **Copiar cURL** / **Copiar JSON**)
- `sessionStorage` `fluxoai_last_agent_task_id`: última task criada na home web-next ou no admin → pré-preenche dispatch/callback

## Plugin Paperclip (conciliação Fluxo)

- Pacote: `paperclip/packages/plugins/examples/plugin-fluxo-reconciliation` — tools: pendentes, `match-combo-candidates`, `match-batch`
- Build: `pnpm --filter @paperclipai/plugin-fluxo-reconciliation build`
- Instância: `fluxoApiBase` + `bearerToken` (JWT `POST /v1/auth/login` na API Fluxo); cada tool recebe `tenantId` (ex. `payload.fluxoAi.tenantId` no wakeup)
- Doc: `docs/integrations/paperclip-conciliacao-tools.md`
