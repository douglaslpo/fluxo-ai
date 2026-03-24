# Integracao Paperclip

Este modulo define os contratos de integração entre a plataforma Fluxo AI e o Paperclip.

**Subir Fluxo + Paperclip juntos (dev Windows):** `docs/operations/fluxo-paperclip-full-stack.md` (`scripts/Fluxo-Full-Stack.cmd`). Postgres Paperclip opcional na porta **5433** (`docker compose --profile paperclip` em `infra/docker`).

## Objetivo inicial

- Receber eventos de execucao de agentes (runs, status, custos).
- Disparar tarefas para agentes especialistas por microarea.
- Registrar trilha de auditoria por tenant.

**Ver também:** como este modulo conversa com caixa, RAG e tenancy na plataforma — [`docs/architecture/modulos-fluxo-caixa-composicao.md`](../../docs/architecture/modulos-fluxo-caixa-composicao.md) e ADR [`docs/adr/0002-modulos-dominio-fluxo-caixa.md`](../../docs/adr/0002-modulos-dominio-fluxo-caixa.md). Tarefas de agente podem referenciar **AR/AP** e **projeção** via `payload_template` dos playbooks (presets incluem `suggestedApis`, ex.: `GET .../receivables`, `GET .../payables`, `GET .../cash-projection`). Tools no Paperclip podem encapsular essas rotas com JWT/API key do tenant.

## Ambiente local ativo (status atual)

- Paperclip local: `http://127.0.0.1:<PORT>` (padrão `3100`, conforme `paperclip/.env`)
- API base para integração local: `http://127.0.0.1:<PORT>/api`
- Healthcheck: `http://127.0.0.1:<PORT>/api/health`

## Configuracao recomendada na API Python

- `FLUXO_PAPERCLIP_API_BASE_URL=http://127.0.0.1:3100/api` (ajuste se `PORT` do Paperclip for diferente)
- `FLUXO_PAPERCLIP_AGENT_ID=<uuid-do-agente-no-paperclip>`
- (Opcional no front) `NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID=<mesmo-uuid>` em `apps/web-next/.env.local` — a página `/agentes` envia o ID no dispatch sem precisar colar no browser a cada sessão
- `FLUXO_PAPERCLIP_AGENT_JWT=<token-gerado-no-onboard>` (obrigatorio fora de `local_trusted`)
- `FLUXO_PAPERCLIP_CALLBACK_API_KEY=<segredo-longo>` — para o Paperclip/worker chamar `POST /v1/agents/tasks/{task_id}/runs` sem login de usuario (header `X-Fluxo-Callback-Key` ou `Authorization: Bearer <key>`)
- `FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET=<segredo>` — opcional; com headers `X-Fluxo-Timestamp` + `X-Fluxo-Signature` valida integridade do body (detalhes em `docs/integrations/paperclip-fluxo-callback.md`)

Guia passo a passo (cURL, Python, rede local): `docs/integrations/paperclip-fluxo-callback.md`

Leitura da API (agentes / tools HTTP): `docs/integrations/paperclip-fluxo-read-apis.md`

Eventos de domínio (outbox Postgres + **Pub/Sub Redis** + **Stream** + **webhook** retries/DLQ + tabela **`webhook_delivery_failures`** migr. 007): `docs/architecture/domain-outbox.md` — scripts `redis-domain-outbox-subscribe.ps1`, `redis-domain-outbox-stream-read.ps1`

Conciliação bancária (API + preset `bank-reconciliation-assist`): `docs/architecture/conciliacao-bancaria-mvp.md` e `docs/integrations/paperclip-conciliacao-tools.md` (ex.: `reconciliation-match-batch-body.example.json`). Plugin Paperclip com tools prontas: `paperclip/packages/plugins/examples/plugin-fluxo-reconciliation`.

Copiloto tesouraria (`treasury-ai-copilot`, presets `cashflow-realized-ai` / `cashflow-projected-ai`): plugin de leitura `paperclip/packages/plugins/examples/plugin-fluxo-treasury-read` + callback `plugin-fluxo-ai-bridge`. Ver `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md`.

## Plugin Paperclip (callback pronto)

- Código: `paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge` (tool `report-run-to-fluxo`)
- Índice: `services/paperclip-fluxo-bridge/README.md`

### Config da instância (UI Paperclip)

Exemplo de JSON para colar na configuração da instância do plugin (ajuste seguir a UI do Paperclip: objeto JSON ou campos equivalentes):

```json
{
  "fluxoApiBase": "http://127.0.0.1:8000",
  "callbackApiKey": "<FLUXO_PAPERCLIP_CALLBACK_API_KEY>",
  "hmacSecret": "",
  "callbackMaxRetries": 3,
  "callbackRetryBaseMs": 250,
  "autoCallbackOnQueued": false
}
```

- **`autoCallbackOnQueued: true`**: primeiro callback `running` automático no `heartbeat.run.queued` — exige migração `002_agent_run_idempotency` na API (`GET /health/db`).
- **Gerador nos painéis:** `apps/web-next` → `/agentes` → secção recolhida **“Callback, plugin e cURL”** → **Gerar JSON**; `apps/admin-web` → seção **Integração Paperclip** → **“4) Gerar JSON…”** (usa URL base Fluxo + callback key digitada localmente).

## Smoke sem UI (opcional)

PowerShell (na pasta deste README): `.\smoke-fluxo-api.ps1` — chama `/health` e `/health/db` (aviso se faltar tabela de idempotência).

Nos painéis **web-next** e **admin-web**, após gerar cURL ou JSON do plugin, use **Copiar cURL** / **Copiar JSON** (`navigator.clipboard`).

## Checklist E2E (local)

1. Subir Postgres Fluxo com `002_agent_run_idempotency` (`GET /health/db` → `agent_run_idempotency_table: true` se for usar idempotência / plugin com header ou `autoCallbackOnQueued`).
2. API Python com `FLUXO_PAPERCLIP_*` e `FLUXO_PAPERCLIP_CALLBACK_API_KEY` alinhada ao plugin.
3. Paperclip com plugin instalado; config gerada conforme acima.
4. `POST /v1/agents/tasks` → `POST .../dispatch` (header `X-Fluxo-Correlation-Id` opcional) → verificar run no Paperclip e callbacks em `GET .../agents/runs` (tenant).

## Desenvolvimento: última task na sessão

Chave `fluxoai_last_agent_task_id` no `sessionStorage` (web-next + admin-web) para reutilizar o UUID após `POST /v1/agents/tasks`.

## Dispatch (wakeup)

1. `POST /v1/agents/tasks` — cria a task e o payload (inclui `retrievalContext` quando houver).
2. `POST /v1/agents/tasks/{task_id}/dispatch` — chama `POST {FLUXO_PAPERCLIP_API_BASE_URL}/agents/{paperclip_agent_id}/wakeup` com o payload em `fluxoAi`.

Body opcional do dispatch: `paperclip_agent_id`, `source`, `triggerDetail`, `reason`, `idempotencyKey`, `forceFreshSession`, `correlationId` (ou header `X-Fluxo-Correlation-Id`). Resposta inclui `correlation_id`.

## Contrato inicial de evento (rascunho)

```json
{
  "tenantId": "uuid",
  "agentKey": "cashflow-receivables-specialist",
  "taskType": "receivables_reconciliation",
  "payload": {},
  "requestedBy": "system|user"
}
```

## Status (integracao atual)

- `POST /v1/agents/tasks`, `dispatch`, callback `POST /v1/agents/tasks/{id}/runs` com auditoria e custos em R$.
- Idempotencia de callback: `X-Fluxo-Idempotency-Key` + tabela `agent_run_idempotency` (migracao `002_*`).
- Plugin Paperclip: `@paperclipai/plugin-fluxo-ai-bridge` / tool `report-run-to-fluxo`.
- Verificacao operacional: `GET /health/db` na API Fluxo (`agent_run_idempotency_table: true|false`).

## Proximos incrementos sugeridos

- Metricas/tracing (OpenTelemetry) alem do header `X-Fluxo-Correlation-Id` ja suportado (dispatch, wakeup, callback, auditoria).

**Ja entregue:** correlation id; retries no plugin; evento **`heartbeat.run.queued`** com **`payload.fluxoAi`**; plugin com **`autoCallbackOnQueued`** (opt-in) para callback `running` automatico com idempotencia `pc-autoq:{runId}:{taskId}:running`.

## Contrato atual de handoff (API)

```json
{
  "tenant_id": "uuid",
  "agent_key": "cashflow-receivables-specialist",
  "task_type": "receivables_reconciliation",
  "micro_area": "contas_a_receber",
  "retrieval_query": "inadimplencia",
  "payload": {
    "source": "web-next"
  }
}
```

O endpoint complementa automaticamente o payload com `retrievalContext` baseado nos chunks de documentos do tenant e grava auditoria.

## Callback de execucao (agent runs)

Para registrar progresso/resultado da execucao de um agente:

- `POST /v1/agents/tasks/{task_id}/runs`

Payload:

```json
{
  "agent_task_id": "uuid-da-task",
  "status": "running|completed|failed",
  "output": {},
  "cost_usd": 0.12
}
```

Esse callback atualiza o status da task, persiste `agent_runs` e grava auditoria.
Para operacao no Brasil, dashboards e resumos devem priorizar exibicao em R$.

**Idempotencia:** header opcional `X-Fluxo-Idempotency-Key` (1-200 chars). Mesma chave + mesmo corpo JSON (bytes) -> resposta replay com `X-Fluxo-Idempotent-Replay: true` sem duplicar run; mesma chave + corpo diferente -> HTTP 409. Tabela `agent_run_idempotency` (ver `infra/docker/postgres/init/002_agent_run_idempotency.sql`). **Aplicar migracao em bancos antigos:** `infra/docker/postgres/apply-002-agent-run-idempotency.ps1` ou SQL manual; sem tabela + header de idempotencia -> HTTP **503**.

## Consultas operacionais

- `GET /v1/tenants/{tenant_id}/agents/tasks` (lista tasks com total de runs e custo agregado)
- `GET /v1/tenants/{tenant_id}/agents/runs` (lista runs com filtros)

## Roteamento LLM por prioridade

- `GET /v1/tenants/{tenant_id}/llm-providers/recommended`

Retorna o provedor ativo com menor prioridade numerica para uso como default no handoff de tarefas.

No `POST /v1/agents/tasks`, se `provider_key`/`model` nao forem enviados, o backend tenta selecionar automaticamente este recomendado.

## Custos consolidados de execucao

- `GET /v1/tenants/{tenant_id}/agents/cost-summary`

Consolida custo total, custo medio e distribuicao de runs por status no periodo.

## Fallback chain e operacao

- `GET /v1/tenants/{tenant_id}/llm-providers/fallback-chain`
- `GET /v1/tenants/{tenant_id}/ops-summary`

Esses endpoints suportam operacao diaria e roteamento resiliente para tarefas dos agentes.

## Escopo de mercado

O core desta plataforma deve permanecer generico para qualquer setor e mercado, com especializacoes por microarea via configuracao (nao hardcode no dominio).

## Playbooks configuraveis por tenant

- `PUT /v1/tenants/{tenant_id}/playbooks`
- `PATCH /v1/tenants/{tenant_id}/playbooks/{playbook_id}`
- `GET /v1/tenants/{tenant_id}/playbooks`
- `POST /v1/tenants/{tenant_id}/playbooks/{playbook_id}/run`
- `GET /v1/playbook-presets`
- `POST /v1/tenants/{tenant_id}/playbooks/from-preset/{preset_key}`

Playbooks permitem configurar execucoes por setor/mercado de forma parametrica, mantendo o core generico.
