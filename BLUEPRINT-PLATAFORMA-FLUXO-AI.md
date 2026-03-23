# Blueprint Plataforma Fluxo AI

## Objetivo

Criar uma plataforma SaaS multiusuario de fluxo de caixa com agentes de IA especialistas por microarea, usando orquestracao do Paperclip e RAG para ingestao de documentos, com suporte a multiplos nichos de negocio.

## Diretrizes de produto

- Multi-tenant por organizacao (tenant), com isolamento forte de dados.
- Usuario administrador global (plataforma) com visao completa.
- Usuarios administradores por tenant (empresa cliente).
- Suporte centralizado para administracao (tickets e atendimento).
- Multi-LLM: modelos gratuitos/self-hosted e pagos, com fallback e politica de custo.

## Arquitetura alvo (high level)

- Frontend web: Next.js + React + TypeScript (App Router).
- Backend de dominio: Python (FastAPI) para regras de negocio, RAG e pipelines.
- Orquestracao de agentes: Paperclip (Node + React) integrado ao backend via APIs/eventos.
- Banco principal: PostgreSQL (multi-tenant + auditoria).
- Cache e filas leves: Redis.
- Armazenamento de documentos: S3 compativel (MinIO local / S3 em producao).
- Observabilidade: OpenTelemetry + logs estruturados.

## Modulos principais

1. IAM e tenancy
   - Cadastro de organizacao, usuarios, papeis (owner, manager, analyst, support, admin-plataforma).
   - RBAC + escopo por tenant.
   - SSO opcional por tenant.

2. Core de fluxo de caixa
   - Contas a pagar/receber.
   - Conciliacao de entradas/saidas.
   - Projecao de caixa e alertas.
   - DRE simplificada por periodo.

3. Hub de documentos e RAG
   - Upload de PDF/planilhas/contratos/comprovantes.
   - Extracao + chunking + embeddings.
   - Indexacao vetorial por tenant e por microarea.
   - Controle de versao e trilha de auditoria.

4. Agentes especialistas (Paperclip)

   - UI cliente (`web-next`) e admin podem compartilhar o último `agent_task_id` via `sessionStorage` (`fluxoai_last_agent_task_id`) para acelerar dispatch/callback em desenvolvimento.
   - A rota `/fluxo-projetado-ia` inclui **hub leigo** (guia em 4 passos, checklist, atalho ao painel Paperclip em `http://localhost:5173` ou `NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL`) alinhado a `/fluxo-real-ia`. Ver `docs/product/fluxo-projetado-ia-hub.md`.
   - Agente de Contas a Pagar.
   - Agente de Contas a Receber.
   - Agente de Conciliacao.
   - Agente de Projecao e Risco de Caixa.
   - Agente de Compliance Financeiro.
   - Agente Supervisor (coordena os especialistas).

5. Suporte e operacao
   - Central de tickets e SLA.
   - Encaminhamento automatico para admin global.
   - Base de conhecimento e respostas assistidas por IA.

## Modelo de dados inicial (PostgreSQL)

- tenants
- users
- memberships
- roles
- cash_accounts
- cash_transactions
- receivables
- payables
- forecasts
- documents
- document_chunks
- embeddings_metadata
- agents
- agent_runs
- agent_run_idempotency (deduplicacao de callback `POST .../runs` via `X-Fluxo-Idempotency-Key`)
- tickets
- audit_logs
- llm_providers
- llm_usage

## Estrategia multi-LLM

- Registry de provedores/modelos por tenant.
- Politica de roteamento:
  - qualidade (tarefas criticas),
  - custo (tarefas rotineiras),
  - latencia (respostas em tempo real).
- Fallback automatico entre provedores.
- Limites por tenant: custo diario/mensal e rate-limit.

## Integracao Paperclip + RAG

- Callback de runs para a API Fluxo suporta **idempotencia** (`X-Fluxo-Idempotency-Key`); plugin `plugin-fluxo-ai-bridge` envia chave por padrao e **retries** em 502/503/504.
- **Correlation id** (`X-Fluxo-Correlation-Id`) do dispatch ao callback, com trilha em `audit_logs` e no payload `fluxoAi` do wakeup.
- Paperclip: evento **`heartbeat.run.queued`** expõe **`payload.fluxoAi`** (resumo) para plugins observarem `taskId` / `correlationId` sem parsing manual do body do wakeup.
- Plugin `plugin-fluxo-ai-bridge`: opcional **`autoCallbackOnQueued`** — primeiro callback `running` automático com idempotência dedicada (`pc-autoq:...`).
- UIs **web-next** (`/agentes`) e **admin-web** geram **JSON de config** da instância do plugin e **copiam** snippets para o clipboard; script **`services/paperclip-integration/smoke-fluxo-api.ps1`** para health rápido.
- Paperclip orquestra tarefas e ciclo de vida de agentes.
- Backend Python fornece:
  - servico de ingestao e indexacao,
  - retrieval contextual por microarea,
  - ferramentas para agentes consultarem dados financeiros.
- Cada agente recebe:
  - contexto do tenant,
  - objetivos do periodo,
  - acesso restrito por papel e trilha de auditoria.

## Seguranca e compliance

- Isolamento por tenant em todas as tabelas criticas.
- Criptografia em repouso (documentos/segredos) e em transito.
- Secrets manager para chaves de LLM.
- Auditoria de operacoes humanas e de agentes.
- Politica de retencao de dados por tenant.

## Fases de implementacao

Fase 1 - Fundacao:
- Monorepo com apps web, api e workers.
- Auth + tenancy + RBAC.
- CRUD financeiro base + dashboard inicial.

Fase 2 - Documentos e RAG:
- Pipeline de ingestao.
- Busca semantica por tenant.
- Primeiros agentes especialistas em modo assistido.

Fase 3 - Automacao:
- Orquestracao completa via Paperclip.
- Rotinas recorrentes com aprovacoes.
- Controle de custo multi-LLM + fallback.

Fase 4 - Escala SaaS:
- Billing por tenant.
- Observabilidade completa.
- Suporte com SLA e painel admin global.

## Estrutura recomendada de repositorio

- apps/web-next
- apps/api-python
- apps/worker-python
- apps/admin-web
- services/paperclip-integration
- packages/shared-types
- packages/ui
- infra/docker
- infra/k8s
- docs/adr
- docs/architecture

## Documentacao de composicao (modulos)

- Plano de **fronteiras de modulos**, integracao entre API, web, RAG e Paperclip: [`docs/architecture/modulos-fluxo-caixa-composicao.md`](docs/architecture/modulos-fluxo-caixa-composicao.md)
- Decisao formal (ADR): [`docs/adr/0002-modulos-dominio-fluxo-caixa.md`](docs/adr/0002-modulos-dominio-fluxo-caixa.md)
- Indice `docs/architecture`: [`docs/architecture/README.md`](docs/architecture/README.md)

## Proximo passo objetivo

Implementar um MVP em 3 sprints:
- Sprint 1: tenancy + auth + transacoes de caixa.
- Sprint 2: ingestao de documentos + retrieval basico.
- Sprint 3: 2 agentes especialistas (receber/pagar) + painel admin.
