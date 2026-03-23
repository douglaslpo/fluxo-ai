# Runbook: Iniciar e Consumir Paperclip

## Objetivo

Subir o Paperclip com segurança e integrar com a plataforma Fluxo AI para orquestração de agentes.

## 1) Diagnóstico do ambiente

- Node: OK
- pnpm: OK
- Docker: indisponível no ambiente atual
- Observação crítica em Windows: `embedded-postgres` falha com `invalid byte sequence for encoding UTF8` em perfis com acento.

## 2) Inicialização recomendada (Windows atual)

Usar PostgreSQL externo (local/remoto) e desabilitar dependência do embedded DB.

### 2.1 Preparar PostgreSQL

- Criar usuário: `paperclip`
- Criar base: `paperclip`
- Garantir acesso local em `127.0.0.1:5432`

### 2.2 Subir Paperclip (recomendado)

No diretório `paperclip`:

```powershell
pnpm install
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts/start-paperclip-windows.ps1" -DatabaseUrl "postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"
```

Observacao:

- O script prioriza `3100`; se a porta estiver ocupada, o Paperclip pode subir em `3101`.
- No ambiente atual, a instancia ativa esta em `http://127.0.0.1:3101`.

### 2.3 Validar saúde

```powershell
curl http://localhost:3101/api/health
curl http://localhost:3101/api/companies
```

### 2.3.1 API Fluxo — Postgres e migração de idempotência

```powershell
curl http://127.0.0.1:8000/health/db
```

Resposta esperada inclui `agent_run_idempotency_table`: `true` após aplicar `002_agent_run_idempotency.sql` (ou init Docker em ordem). Se `false`, callbacks com header de idempotência (plugin Paperclip) podem retornar **503** até migrar.

### 2.3.2 JSON de config do plugin (painéis Fluxo)

Em **web-next** (`/agentes`) ou **admin-web** (Integração Paperclip), use o passo **“4) Gerar JSON…”** para montar a config da instância `@paperclipai/plugin-fluxo-ai-bridge` com a mesma URL base da API e a callback key digitada localmente (não enviada ao servidor). Botões **Copiar cURL** e **Copiar JSON** usam a área de transferência.

### 2.3.3 Smoke API (sem browser)

```powershell
Set-Location "<repo>\services\paperclip-integration"
.\smoke-fluxo-api.ps1
```

## 2.4 PostgreSQL da API Fluxo (migracao de idempotencia)

Se o banco foi criado **antes** da tabela `agent_run_idempotency`, aplique:

- Script SQL: `infra/docker/postgres/init/002_agent_run_idempotency.sql`
- Ou: `infra/docker/postgres/apply-002-agent-run-idempotency.ps1` (`-UseDockerExec` com o container `fluxoai-postgres`, ou `DATABASE_URL` + `psql` no PATH)

Sem isso, callbacks com `X-Fluxo-Idempotency-Key` (ex.: plugin `report-run-to-fluxo`) retornam **503** com mensagem orientando a migracao.

## 3) Fluxo de consumo pela plataforma

1. Configurar providers LLM por tenant
2. Obter provider recomendado e fallback chain
3. Criar task com retrieval context
4. Disparar wakeup no Paperclip: `POST /v1/agents/tasks/{task_id}/dispatch` (com `FLUXO_PAPERCLIP_AGENT_ID` ou `paperclip_agent_id` no body)
5. Receber callbacks de run — ver `docs/integrations/paperclip-fluxo-callback.md` (`FLUXO_PAPERCLIP_CALLBACK_API_KEY`, HMAC opcional, ou token de usuario). Com wakeup vindo da API Fluxo (`payload.fluxoAi`), o Paperclip inclui um resumo em **`heartbeat.run.queued.payload.fluxoAi`** (plugins / observabilidade). Plugin `fluxo-ai-bridge`: `autoCallbackOnQueued` (opt-in) dispara callback `running` automático com idempotência dedicada.
6. Monitorar custos (R$) e operação no painel

## 4) Endpoints de integração usados

- `POST /v1/agents/tasks`
- `POST /v1/agents/tasks/{task_id}/dispatch`
- `POST /v1/agents/tasks/{task_id}/runs`
- `GET /v1/tenants/{tenant_id}/agents/tasks`
- `GET /v1/tenants/{tenant_id}/agents/runs`
- `GET /v1/tenants/{tenant_id}/agents/cost-summary`
- `GET /v1/tenants/{tenant_id}/llm-providers/recommended`
- `GET /v1/tenants/{tenant_id}/llm-providers/fallback-chain`
- `GET /v1/tenants/{tenant_id}/ops-summary`
- `GET /v1/tenants/{tenant_id}/playbooks`
- `POST /v1/tenants/{tenant_id}/playbooks/{playbook_id}/run`

## 5) Regras obrigatórias do produto

- Custos e painéis operacionais em `R$` (Brasil).
- Core genérico para qualquer setor/mercado.
- Especialização via configuração por tenant (`sector`, `market_segment`, `micro_area`, playbooks).
