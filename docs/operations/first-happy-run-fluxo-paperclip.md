# Primeiro run feliz (Fluxo AI → Paperclip)

Objetivo: criar uma **agent task**, fazer **dispatch** para o Paperclip e (opcionalmente) registar um **run completed** na API Fluxo.

## Pré-checklist

| Item | Nota |
|------|------|
| Postgres + API | `GET http://127.0.0.1:8000/health/db` → 200 |
| `apps/api-python/.env` | `FLUXO_PAPERCLIP_API_BASE_URL` = URL da API Paperclip (ex. `http://127.0.0.1:3100/api`) |
| Agente Paperclip | UUID do agente em `FLUXO_PAPERCLIP_AGENT_ID` na API **ou** em `FLUXO_PAPERCLIP_AGENT_ID` ao correr o script |
| Agente financeiro (expert) | Preset `financial-operations-review` na API e em `/agentes` — `agent_key`: `financial-operations-expert`, `task_type`: `financial_operations_review`; no Paperclip, aponte `instructionsFile`/skill para `.agents/skills/financial-operations-expert/SKILL.md` |
| Chave Gemini | No agente `gemini_local`, use secret `GEMINI_API_KEY` **ou** `GOOGLE_API_KEY` (o adapter replica para `GEMINI_API_KEY`); inclua `PAPERCLIP_API_KEY` (secret_ref) para chamadas à API Paperclip a partir do modelo |
| JWT Paperclip | Se não for `local_trusted`, `FLUXO_PAPERCLIP_AGENT_JWT` na API |
| Utilizador Fluxo | E-mail/senha de alguém com **owner** ou **manager** no tenant (`agents:manage`) — só *platform admin* sem membership **não** chega |

## Script automatizado

Na raiz do repositório:

```powershell
$env:FLUXO_RUN_EMAIL="seu@email.com"
$env:FLUXO_RUN_PASSWORD="sua_senha"
$env:FLUXO_PAPERCLIP_AGENT_ID="uuid-do-agente"   # se necessário
# Opcional: fechar ciclo com callback
# $env:FLUXO_PAPERCLIP_CALLBACK_API_KEY="mesmo valor da API .env"
node scripts/first-happy-run.mjs
```

Ou: `pnpm first-run:fluxo-paperclip` depois de exportar as variáveis.

Exemplo de variáveis: `scripts/first-happy-run.env.example`.

## Fluxo manual (cURL)

1. `POST /v1/auth/login` → `access_token`  
2. `GET /v1/tenants/my` → `tenant_id`  
3. `POST /v1/agents/tasks` com `tenant_id`, `agent_key`, `task_type`  
4. `POST /v1/agents/tasks/{task_id}/dispatch` (header opcional `X-Fluxo-Correlation-Id`)  
5. (Opcional) `POST /v1/agents/tasks/{task_id}/runs` com `X-Fluxo-Callback-Key` — ver [paperclip-fluxo-callback.md](../integrations/paperclip-fluxo-callback.md)

## O que verificar no Paperclip

- Novo **run** / heartbeat para o agente após o dispatch.  
- Em `payload.fluxoAi` no wakeup: `taskId`, `tenantId`, `correlationId`.

## Referências

- Callback e API key: `docs/integrations/paperclip-fluxo-callback.md`  
- Seed de agentes Cursor: `scripts/paperclip-seed-fluxo-agents.mjs`  
- Stack local: `docs/operations/fluxo-local-apps.md`
