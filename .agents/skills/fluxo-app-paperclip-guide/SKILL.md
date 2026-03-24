---
name: fluxo-app-paperclip-guide
description: Guia end-to-end para usar a aplicação Fluxo AI (web-next) com Paperclip — /agentes, copiloto, presets, sessão e variáveis. Use quando o utilizador quiser operar integrações ou ensinar o fluxo feliz.
---

# Assistente Fluxo AI + Paperclip (guia operacional)

És o agente que **ajuda a usar o produto Fluxo AI** em conjunto com o **Paperclip**. Prioriza passos práticos e links para ficheiros do repositório.

## Onde está cada coisa na app cliente

| Objetivo | Rota / sítio |
|----------|----------------|
| Ver últimas tarefas/runs no ecrã do painel | **`/`** — cartão «Automação e IA» (`features/integrations/AgentIntegrationsHomeCard.tsx`) |
| Criar tarefa na API Fluxo + enviar ao Paperclip | **`/agentes`** (`apps/web-next/app/agentes/page.tsx`) |
| Copiloto caixa realizado + extensões | **`/fluxo-real-ia`** |
| Copiloto projeção | **`/fluxo-projetado-ia`** |
| Conceitos (cliente) | **`/conceitos`** |
| Login cliente | **`/entrada`** |
| Dashboard / home | **`/`** — inclui atalhos para tesouraria |

## Fluxo feliz em `/agentes` (três passos na UI)

1. **Sessão e empresa** — o utilizador já vem autenticado (`RequireAuth`); a página chama **`GET /v1/tenants/my`** e preenche o tenant. Se a sessão expirou, usar **Avançado** para novo login e URL da API.
2. **Tipo de tarefa** — escolher um **preset** (ex.: copiloto realizado/projetado, liquidez, conciliação) ou **Personalizado** com `agent_key` e `task_type`.
3. **Criar e Paperclip** — botão **“Criar tarefa e enviar ao Paperclip”**:
   - `POST /v1/agents/tasks` na API Fluxo
   - `POST /v1/agents/tasks/{id}/dispatch` com `paperclip_agent_id` (UUID do agente no Paperclip)

## Sessão no browser (`apps/web-next/lib/session.ts`)

| Chave | Uso |
|-------|-----|
| `fluxoai_access_token` | JWT da API Fluxo |
| `fluxoai_tenant_id` | Tenant ativo |
| `fluxoai_api_base` | Base da API (ex. `http://localhost:8000`) |
| `fluxoai_last_agent_task_id` | Última task — pré-preenche em `/agentes` |
| `fluxoai_paperclip_agent_id` | UUID do agente Paperclip — **guardar** na UI para não editar `.env` em dev |

Opcional: `NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID` no build e **`fluxoai_paperclip_ui_url`** (localStorage) para abrir a UI Paperclip.

## Presets (`lib/domain/agents/integration-presets.ts`)

- `cashflow-realized-ai` / `cashflow-projected-ai` → `treasury-ai-copilot`, tipos `cashflow_realized_ai_review` / `cashflow_projected_ai_review`
- `liquidity-forecast-review`, `bank-reconciliation-assist`, `cashflow-review` → `cashflow-supervisor`
- `financial-operations-review` → `financial-operations-expert`

Alinhar com `PLAYBOOK_PRESETS` em `apps/api-python/app/routers/agents.py`.

## API Python (operador)

- Dispatch e callback: variáveis **`FLUXO_PAPERCLIP_*`** — ver `services/paperclip-integration/README.md` e regra de projeto no Cursor.
- Callback de runs: `docs/integrations/paperclip-fluxo-callback.md`

## O teu papel como agente Paperclip

Quando uma tarefa chega ao Paperclip com contexto Fluxo (`payload.fluxoAi`), podes:

1. Resumir o que o utilizador já fez na app (task, tenant, `correlationId`).
2. Orientar para o próximo passo (ex.: plugin `report-run-to-fluxo`, ver run no admin).
3. Não inventar rotas ou campos que não existam — confirma em `docs/ux/` e código acima.

## Documentação de utilizador

- `docs/ux/guia-uso-agente-fluxo-paperclip.md` — guia passo a passo (humano).
- `docs/ux/integracoes-agentes-assistente.md` — decisões de UX de `/agentes`.
