# Fluxo AI Platform

Plataforma SaaS multi-tenant para fluxo de caixa com agentes de IA especialistas por microarea.

## Stack base

- Web: Next.js + React + TypeScript
- API/Workers: Python (FastAPI)
- Banco: PostgreSQL
- Cache/Fila: Redis
- Objetos: MinIO (S3 compativel)
- Orquestracao de agentes: Paperclip (integracao inicial em `services/paperclip-integration`)

## Estrutura

- `apps/web-next`: Aplicacao principal do cliente (`features/*` por dominio, `lib/domain/*` + `lib/api/*` para clientes HTTP — ver `apps/web-next/features/README.md`)
- `apps/admin-web`: Painel administrativo global
- `apps/api-python`: API de dominio (tenancy, fluxo de caixa, RAG)
- `apps/worker-python`: Workers de processamento assinc.
- `infra/docker`: Ambiente local de infraestrutura
- `services/paperclip-integration`: Contratos e integração com Paperclip
- `services/paperclip-fluxo-bridge`: Ponteiro para o plugin Paperclip → callback Fluxo
- `paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge`: Plugin `report-run-to-fluxo`
- `docs/adr`: Decisoes arquiteturais
- `docs/architecture`: Plano modular (fluxo de caixa + composicao com RAG/Paperclip) — ver [`docs/architecture/README.md`](docs/architecture/README.md)

## Como iniciar (local)

**Linux / macOS:** `./scripts/fluxo-local-iniciar.sh` — sobe Docker (Postgres, Redis, MinIO) e aplica **todas** as migrações SQL (`001`–`009`). API opcional: `./scripts/fluxo-local-iniciar.sh --with-api`. Guia: [`docs/operations/fluxo-local-linux.md`](docs/operations/fluxo-local-linux.md). Apps em paralelo (BD já pronto): `./scripts/fluxo-local-apps.sh`.

**Windows (recomendado):** duplo clique em `scripts/Fluxo-Local-Iniciar.cmd` — sobe Docker (Postgres, Redis, MinIO) e aplica **todas** as migrações SQL (`001`–`009`). Com API numa janela extra: `scripts\Fluxo-Local-Iniciar.cmd -ComApi`. Guia detalhado: [`docs/operations/fluxo-local-windows.md`](docs/operations/fluxo-local-windows.md).

**Só base de dados (script único):** `infra/docker/postgres/apply-all-migrations.ps1 -UseDockerExec` — lista editável no próprio script; ver [`infra/docker/postgres/MIGRATIONS.md`](infra/docker/postgres/MIGRATIONS.md).

**Postgres local (sem Docker):** utilizador app `fluxoai`/`fluxoai`, BD `fluxoai`; superuser típico `postgres`/`postgres`. Setup: `infra/docker/postgres/setup-local-postgres.ps1`, depois `DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai` + `apply-all-migrations.ps1`. Detalhes: [`docs/operations/fluxo-local-windows.md`](docs/operations/fluxo-local-windows.md).

**Com BD/Redis já locais — subir API + web + admin:** `scripts/Fluxo-Local-Apps.cmd` ou `.\scripts\fluxo-local-apps.ps1` (janelas separadas). Guia: [`docs/operations/fluxo-local-apps.md`](docs/operations/fluxo-local-apps.md).

1. Suba infraestrutura:
   - `docker compose -f infra/docker/docker-compose.yml up -d`
2. Instale dependencias JS:
   - `pnpm install`
3. Rode app web:
   - `pnpm dev:web` → [http://localhost:3000](http://localhost:3000) — fluxo de caixa em `/`, **Agentes + Paperclip** em `/agentes` (cURL de callback + **JSON de config do plugin**, passo 4)
4. Rode admin web:
   - `pnpm dev:admin` (Integração Paperclip: **Copiar cURL/JSON** na mesma página)
5. Rode API Python:
   - `cd apps/api-python && python -m uvicorn app.main:app --reload --port 8000`
   - Testes rápidos (opcional): `cd apps/api-python && pip install -e ".[dev]" && pytest -q`
   - Postgres + migração idempotência: `GET http://127.0.0.1:8000/health/db` → `agent_run_idempotency_table`
6. Rode worker:
   - `cd apps/worker-python && pip install "psycopg[binary]>=3.2.9" "redis>=5.0.0" && python -m worker.main`
   - Opcional: `FLUXO_REDIS_URL` (Pub/Sub), `FLUXO_REDIS_STREAM_KEY` (Stream), `FLUXO_DOMAIN_OUTBOX_WEBHOOK_*` (POST JSON + HMAC, retries, DLQ) — ver `apps/worker-python/.env.example` e `docs/architecture/domain-outbox.md`
7. Suba o Paperclip (Windows + Postgres externo):
   - `cd paperclip`
   - `powershell -NoProfile -ExecutionPolicy Bypass -File "scripts/start-paperclip-windows.ps1" -DatabaseUrl "postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"`
   - usar `http://127.0.0.1:3101/api` quando `3100` estiver ocupada

## Endpoints MVP atuais

- `GET /health` / `GET /health/db` (Postgres + presença da tabela `agent_run_idempotency`)
- `POST /v1/auth/login`
- `POST /v1/tenants`
- `GET /v1/tenants/my`
- `PUT /v1/tenants/{tenant_id}/memberships` (owner do tenant)
- `POST /v1/tenants/{tenant_id}/cash-transactions`
- `GET /v1/tenants/{tenant_id}/cash-transactions`
- `GET /v1/tenants/{tenant_id}/financial-summary`
- `POST /v1/tenants/{tenant_id}/receivables` / `GET` / `PATCH .../receivables/{id}` (migração `003_receivables_payables.sql`)
- `POST /v1/tenants/{tenant_id}/payables` / `GET` / `PATCH .../payables/{id}`
- `GET /v1/tenants/{tenant_id}/cash-projection?horizon_days=30` (agrega caixa + AR/AP; requer migração 003)
- `POST/GET/DELETE /v1/tenants/{tenant_id}/forecasts` (cenários persistidos; migração `004_cash_forecasts.sql`)
- `POST/GET/PATCH .../bank-reconciliation-lines` + import CSV/OFX + `GET .../{lineId}/match-candidates` + `POST .../match-combo-candidates`; `GET .../webhook-delivery-failures` + `GET /v1/platform/webhook-delivery-failures` (conciliação + falhas webhook; migr. **006** / **007**)
- `GET /v1/playbook-presets` (inclui `liquidity-forecast-review`; presets AR/AP com `domain`/`suggestedApis` no template ao criar via `from-preset`)
- `POST /v1/tenants/{tenant_id}/tickets`
- `GET /v1/tenants/{tenant_id}/tickets`
- `GET /v1/admin/tickets` (somente admin da plataforma)
- `PATCH /v1/admin/tickets/{ticket_id}` (somente admin da plataforma)
- `GET /v1/admin/audit-logs` (somente admin da plataforma)
- `POST /v1/tenants/{tenant_id}/documents` (cria documento e enfileira ingestao)
- `GET /v1/tenants/{tenant_id}/documents`
- `GET /v1/tenants/{tenant_id}/ingestion-jobs`
- `GET /v1/tenants/{tenant_id}/documents/{document_id}/chunks`
- `GET /v1/tenants/{tenant_id}/documents/{document_id}/embeddings-metadata`
- `GET /v1/tenants/{tenant_id}/audit-logs`
- `GET /v1/tenants/{tenant_id}/rag/retrieve?query=...&micro_area=...`
- `POST /v1/agents/tasks` (handoff inicial para Paperclip com retrievalContext)
- `POST /v1/agents/tasks/{task_id}/dispatch` (dispara wakeup no Paperclip: `/api/agents/:id/wakeup`)
- `POST /v1/agents/tasks/{task_id}/runs` (callback de execucao; usuario, API key ou HMAC opcional; idempotencia `X-Fluxo-Idempotency-Key` — ver `docs/integrations/paperclip-fluxo-callback.md` e migracao `infra/docker/postgres/init/002_agent_run_idempotency.sql`)
- `GET /v1/tenants/{tenant_id}/agents/tasks`
- `GET /v1/tenants/{tenant_id}/agents/runs`
- `GET /v1/tenants/{tenant_id}/agents/cost-summary`
- `PUT /v1/tenants/{tenant_id}/llm-providers`
- `GET /v1/tenants/{tenant_id}/llm-providers`
- `GET /v1/tenants/{tenant_id}/llm-providers/recommended`
- `GET /v1/tenants/{tenant_id}/llm-providers/fallback-chain`
- `GET /v1/tenants/{tenant_id}/ops-summary`
- `PUT /v1/tenants/{tenant_id}/playbooks`
- `PATCH /v1/tenants/{tenant_id}/playbooks/{playbook_id}`
- `GET /v1/tenants/{tenant_id}/playbooks`
- `POST /v1/tenants/{tenant_id}/playbooks/{playbook_id}/run`
- `GET /v1/playbook-presets`
- `POST /v1/tenants/{tenant_id}/playbooks/from-preset/{preset_key}`

## Observacao

O scaffold agora cobre fundacao da Sprint 1 e inicio da Sprint 2 (fila de ingestao RAG com worker), com audit logs e governanca de roles por tenant.

**Bancos criados antes da migração AR/AP:** execute `infra/docker/postgres/apply-003-receivables-payables.ps1` (ou `docker exec` com `init/003_receivables_payables.sql`) para criar `receivables` e `payables`. Novos `docker compose up` com volume limpo aplicam o `init` em ordem.

**Cenários de projeção (`cash_forecasts`):** `infra/docker/postgres/apply-004-cash-forecasts.ps1` ou `init/004_cash_forecasts.sql`.

**Outbox de domínio (eventos assíncronos):** `apply-005-domain-outbox.ps1` ou `init/005_domain_outbox.sql`. O `worker-python` processa a fila antes dos jobs de ingestão — ver `docs/architecture/domain-outbox.md`.

**Conciliação bancária:** `apply-006-bank-reconciliation.ps1` — ver `docs/architecture/conciliacao-bancaria-mvp.md`. Opcional **007** (`apply-007-pg-trgm-webhook-failures.ps1`): `pg_trgm` + tabela `webhook_delivery_failures` — ver `docs/architecture/domain-outbox.md`.

### Padrao de moeda e escopo

- Custos de operacao e dashboards devem priorizar exibicao em `R$` (Brasil).
- O sistema e generico para todos os setores e mercados; especializacoes entram por configuracao de agentes/microareas.
