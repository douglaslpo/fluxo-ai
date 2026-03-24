# Evolução do conhecimento — domínio fluxo de caixa (Fluxo AI)

Registro **vivo** para a equipe e para o agente (via skill `fluxo-caixa-domain`).  
Objetivo: acumular **decisões de produto**, **padrões por tenant** (descritos de forma anonimizada) e **lições de integração** sem misturar dados sensíveis.

## Como usar

- Após pesquisa, discovery com cliente ou mudança relevante na API/UI, adicione uma entrada **nova no topo**.  
- **Nunca** grave PII, valores reais ou segredos. Use “Tenant A — varejo” se necessário.  
- Quando um item virar comportamento estável, mova o detalhe para `docs/architecture/` ou ADR e deixe aqui só um link.

---

## Entradas

### 2026-03-23 — Copiloto tesouraria: `playbookPresetKey` padronizado no payload

- API `apps/api-python/app/routers/agents.py`: `create_playbook_from_preset` passa a gravar `playbookPresetKey` (mantendo `presetKey` por compatibilidade) no `payload_template`.  
- `run_playbook` agora propaga `playbookPresetKey` no payload da tarefa e em `playbook.presetKey`, ajudando executores Paperclip/plugins a inferirem tools sem depender de chave legada.  
- Mantido isolamento multi-tenant: `suggestedApis` continuam com placeholder `{tenantId}` para resolução no runtime do tenant.

### 2026-03-21 — `/agentes` simplificado (presets, sessão unificada, um clique)

- Três passos visíveis; callback/cURL só em “Avançado”; `GET /v1/tenants/my` automático com token; presets em `lib/domain/agents/integration-presets.ts`; `createAgentTask` + `dispatchAgentTask` no cliente; doc `docs/ux/integracoes-agentes-assistente.md`; skill `.agents/skills/integrations-assistant-fluxo-web/SKILL.md`.

### 2026-03-21 — Copiloto tesouraria: insights da API + dispatch Paperclip na UI

- `TreasuryAiCopilotPanel` (modo leigo): leitura automática com `financial-summary` + `cash-transactions` (ou `cash-projection`); `dispatchAgentTask` após `createAgentTask` quando marcado; payload com `clientInsightsSnapshot` e `ragChunksCount`.  
- `lib/treasury/copilot-insights.ts`, `dispatchAgentTask` em `lib/domain/agents/client.ts`; sessão opcional `fluxoai_paperclip_agent_id` (sincroniza com `/agentes`).

### 2026-03-21 — Deep link Integrações com `?task=` (última tarefa do copiloto)

- Links: `/agentes?task={uuid}` pré-preenche o ID da tarefa e atualiza `fluxoai_last_agent_task_id` na sessão; hub `/fluxo-real-ia` mostra CTA quando existe tarefa válida; copiloto liga “Abrir integrações com esta tarefa” ao mesmo URL.

### 2026-03-21 — Hub `/fluxo-real-ia` (extensões, pesquisa multi-caixa, suporte)

- UI: `FluxoRealIaExtensionsHub.tsx` + `TreasuryAiFlowPage.extensionsHub` + `TreasuryAiCopilotPanel` com `audience="lay"` na rota cliente.  
- Pesquisa multi-caixa: respostas em `localStorage` (`fluxoai_multi_caixa_survey_v1`), exportação JSON; sem envio automático ao servidor (privacidade).  
- Docs: `docs/research/multi-caixa-gestao-e-pesquisa.md`, `docs/integrations/paperclip-fluxo-real-ia-agentes.md`, `docs/product/fluxo-real-ia-melhorias-iteracao.md`; ponte `paperclip/FLUXO_BR_INTEGRACAO.md`; skill `.agents/skills/fluxo-real-ia-hub/SKILL.md`.

### 2026-03-21 — Seed sintético `synthetic-marazul`

- `infra/docker/postgres/seed-synthetic-demo.sql` + `apply-seed-synthetic-demo.ps1`; doc `docs/data/synthetic-seed-overview.md`.  
- Utilizador demo: `synthetic.owner@fluxo.seed`; login via `POST /v1/auth/login`; tenants em `GET /v1/tenants/my`.

### 2026-03-21 — Stack unificada Fluxo + Paperclip e arquitetura de conhecimento

- Scripts: `scripts/fluxo-local-full-stack.ps1`, `Fluxo-Full-Stack.cmd`; Compose `infra/docker` com **profile `paperclip`** (Postgres Paperclip em **:5433**).  
- Docs: `docs/operations/fluxo-paperclip-full-stack.md`, `docs/architecture/agent-knowledge-platform-evolution.md`; skill `.agents/skills/fluxo-paperclip-stack/`; admin-web secção **Conhecimento & agentes** (`#agent-evolucao`).  
- `.env.example` Fluxo (bloco Paperclip); `paperclip/.env.example` apontando a `127.0.0.1:5433`.

### 2026-03-21 — Paperclip `plugin-fluxo-treasury-read`

- Pacote: `paperclip/packages/plugins/examples/plugin-fluxo-treasury-read` — tools GET (financial-summary, cash-transactions, cash-projection, forecasts, receivables, payables) com `bearerToken` na instância; log orientador no `heartbeat.run.queued` quando `agentKey` é `treasury-ai-copilot`.  
- Documentação: `docs/integrations/paperclip-fluxo-read-apis.md`, `agente-treasury-ai-copilot.md`, `services/paperclip-integration/README.md`.

### 2026-03-21 — Telas fluxo real/projetado com IA + agente `treasury-ai-copilot`

- Rotas cliente: `/fluxo-real-ia`, `/fluxo-projetado-ia` (`TreasuryAiFlowPage`, painel `TreasuryAiCopilotPanel`). Menu global: **Caixa + IA**, **Projeção + IA**.  
- API: presets `cashflow-realized-ai` e `cashflow-projected-ai`; `task_type` `cashflow_realized_ai_review` / `cashflow_projected_ai_review`; `agent_key` **`treasury-ai-copilot`**.  
- Doc canônica: `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md`. Skill agentes: `.agents/skills/treasury-ai-copilot-fluxo/SKILL.md`.

### 2026-03-21 — Página `/conceitos` e skill `fluxo-caixa-domain`

- `apps/web-next/app/conceitos/page.tsx`: conteúdo voltado ao cliente (realizado × projetado, tabela, exemplos, como começar).  
- Menu global: link **Guia do fluxo** → `/conceitos`.  
- Skill projeto: `.cursor/skills/fluxo-caixa-domain/` para o agente priorizar `docs/fluxo-de-caixa/*` e atualizar este arquivo ao evoluir o domínio.

### 2026-03-21 — Ingestão inicial

- Criada pasta `docs/fluxo-de-caixa/` com guia cliente (realizado × projetado × IA), mapeamento MVP e esta evolução.  
- Skill `.cursor/skills/fluxo-caixa-domain/` aponta para estes arquivos e para `docs/architecture/modulos-fluxo-caixa-composicao.md`.  
- **Princípio reforçado:** isolamento **por tenant**; nenhuma feature deve treinar ou exibir cruzamento de dados entre empresas sem contrato explícito.

<!-- Novas entradas acima desta linha -->
