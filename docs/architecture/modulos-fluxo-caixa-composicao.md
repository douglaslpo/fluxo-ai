# Módulos de fluxo de caixa e composição da plataforma

Este documento define **fronteiras de módulos** bem separados, **como se conectam** e um **plano de evolução** alinhado ao que já existe no monorepo (API Python, web-next, admin, RAG, Paperclip, integrações).

> **Nota:** Não há pasta nomeada `fluxo-de-caixa` no repositório; o **domínio de fluxo de caixa** está hoje concentrado em `cash_transactions` + `financial_summary` na API, na **home** do `web-next` e descrito no `BLUEPRINT-PLATAFORMA-FLUXO-AI.md`. Este plano formaliza a decomposição para crescer sem acoplar tudo na mesma rota ou tela.

---

## 1. Princípios

1. **Tenant como eixo** — todo dado de negócio escopado por `tenant_id`; agentes e RAG seguem o mesmo isolamento.
2. **Módulos = bounded contexts** — cada módulo expõe **APIs estáveis** (REST versionadas em `/v1/...`) e **não acessa** tabelas de outro módulo sem passar por contrato (serviço ou view explícita).
3. **Composição, não monólito de UI** — `web-next` pode agrupar **áreas** (caixa, documentos, agentes), mas o **código** deve refletir módulos (pastas, hooks, clientes API por domínio).
4. **Orquestração externa (Paperclip)** — execução de agentes fora do core; integração via contratos em `services/paperclip-integration` e plugin `plugin-fluxo-ai-bridge`.
5. **Evolução incremental** — tabelas do blueprint (`receivables`, `payables`, `forecasts`) entram **com migrações** e **routers** dedicados, sem quebrar o MVP atual.

---

## 2. Estado atual vs alvo (gap)

| Área | Já implementado (resumo) | Blueprint / alvo |
|------|---------------------------|------------------|
| IAM / tenant | Auth, memberships, RBAC | SSO opcional, papéis finos |
| **Caixa (MVP)** | `cash_transactions`, `financial-summary` | Contas, centros de custo, conciliação |
| AR / AP | `receivables`, `payables` (API + migração 003 + UI `ArApPanel`) | Regras de aprovação, anexos obrigatórios, integração bancária |
| Projeção | `cash-projection` + `cash_forecasts` + UI + runbook leitura Paperclip | alertas automáticos, motor de cenários múltiplos |
| Documentos / RAG | Upload, chunks, retrieval, ingest jobs | Versionamento, políticas por microárea |
| Agentes | Tasks, dispatch, runs, playbooks, LLM providers | Mais especialistas + rotinas |
| Suporte | Tickets (tenant + admin) | SLA, automação |
| Integração Paperclip | Dispatch, callback idempotente, correlation, plugin | Eventos enriquecidos (já com `fluxoAi` no heartbeat) |

---

## 3. Módulos propostos (fronteiras)

Cada módulo lista **responsabilidade**, **apps envolvidos** e **contrato principal**.

### M1 — Identidade, tenancy e governança

- **Responsabilidade:** usuários, sessões, memberships, RBAC, admin plataforma.
- **Código:** `apps/api-python/app/routers/auth.py`, `tenants.py`, `tickets.py` (parcial), `audit_logs.py`.
- **Contrato:** `POST /v1/auth/login`, `GET /v1/tenants/my`, memberships, ações `cash_transactions:*`, `agents:manage`, etc.
- **Depende de:** nenhum módulo de negócio.
- **Usado por:** todos.

### M2 — Livro de caixa e posição (core financeiro MVP)

- **Responsabilidade:** lançamentos de entrada/saída, categorias, resumo por período (base para DRE simplificada).
- **Código:** `cash_transactions.py`, `financial_summary.py`, tabela `cash_transactions`.
- **Front (cliente M2):** `apps/web-next/lib/domain/cashflow` (e reexport `lib/api/cashflow`); UI em `apps/web-next/features/cashflow/CashflowPanel.tsx`, composta na home.
- **Contrato:** `POST/GET .../cash-transactions`, `GET .../financial-summary`.
- **Evolução:** introduzir `cash_accounts` (multi-conta), depois vínculo com AR/AP.
- **Conciliação (MVP):** `bank_reconciliation.py`, tabela `bank_reconciliation_lines` (006), `lib/domain/reconciliation`, `ReconciliationPanel` — alinha extrato (valor assinado) com `cash_transactions`.
- **Usado por:** web-next home, agentes via tools futuros, relatórios.

### M3 — Contas a receber (AR)

- **Responsabilidade:** títulos, vencimentos, status (aberto/liquidado/cancelado), vínculo opcional com documento/comprovante.
- **Código:** `app/routers/receivables.py`, tabela `receivables` (migração 003).
- **Contrato:** `POST/GET /v1/tenants/{id}/receivables`, `PATCH .../receivables/{receivable_id}` (`status`: `settled`|`cancelled`; `cash_transaction_id` opcional; se informado na liquidação, o lançamento de caixa deve ser `inflow`).
- **Front:** `lib/domain/receivables`, `lib/api/receivables`.
- **Conversa com M2:** liquidação referencia `cash_transaction` via FK `cash_transaction_id`.

### M4 — Contas a pagar (AP)

- **Responsabilidade:** idem M3 para saídas.
- **Código:** `app/routers/payables.py`, tabela `payables` (migração 003).
- **Contrato:** espelho de M3; liquidação `paid` com `cash_transaction_id` exige lançamento `outflow`.
- **Front:** `lib/domain/payables`, `lib/api/payables`.
- **Conversa com M2:** pagamento confirma caixa.

### M5 — Documentos, ingestão e RAG

- **Responsabilidade:** upload, jobs, chunks, embeddings metadata, retrieval por `micro_area`.
- **Código:** `documents.py`, worker de ingestão, MinIO.
- **Contrato:** documentos + `GET .../rag/retrieve`.
- **Front:** `apps/web-next/lib/domain/rag` + `features/rag/RetrievedChunksList.tsx`; na home, uso via `features/integrations/RagAgentHandoffCard.tsx`.
- **Conversa com agentes:** `retrievalContext` em `POST /v1/agents/tasks` (já existe no fluxo de handoff).

### M6 — Agentes, playbooks e custo LLM

- **Responsabilidade:** tasks, runs, dispatch Paperclip, playbooks, providers, `ops-summary`, custos em R$.
- **Código:** `agents.py`, `agent_runs.py`, `llm_providers.py`, `tenant_ops.py`.
- **Front:** `apps/web-next/lib/domain/agents`; handoff na home em `features/integrations/RagAgentHandoffCard.tsx` (`payload.domain: "cashflow"`); fluxo Paperclip em `app/agentes/page.tsx`.
- **Contrato:** tasks/dispatch/runs, playbooks, recommended/fallback-chain.
- **Conversa com M2/M3/M4:** via **payload** de task (`task_type`, `micro_area`, `retrieval_query`) e **tools** (endpoints dedicados ou leitura agregada); correlation id e auditoria unificam a trilha.

### M7 — Orquestração Paperclip (adaptador)

- **Responsabilidade:** contratos HTTP, env vars, plugin bridge, runbooks operacionais.
- **Código:** `services/paperclip-integration`, `paperclip/.../plugin-fluxo-ai-bridge`, alterações no servidor Paperclip (ex.: `heartbeat.run.queued`).
- **Contrato:** documentado em `docs/integrations/paperclip-fluxo-callback.md`.
- **Conversa com M6:** wakeup com `payload.fluxoAi`; callback `POST .../runs`.

### M8 — Suporte e operação

- **Responsabilidade:** tickets, fila admin, auditoria legível.
- **Código:** `tickets.py`, admin-web.
- **Conversa:** referência a `tenant_id`, opcionalmente a `agent_task_id` ou documento em metadados futuros.

---

## 4. Como os módulos conversam

### 4.1 Mecanismos (hoje e próximo)

| De | Para | Mecanismo | Exemplo |
|----|------|-----------|---------|
| web-next | M2, M5, M6 | REST + Bearer | Home chama cash-transactions e rag |
| M6 | M7 | REST server→Paperclip | `dispatch` → wakeup |
| M7 | M6 | REST callback + headers | `X-Fluxo-Idempotency-Key`, `X-Fluxo-Correlation-Id` |
| M6 | M5 | Serviço interno (Python) | Montagem de `retrievalContext` na criação de task |
| Agente (tool) | M2/M6 | REST | Plugin chama `/runs`; futuras tools chamam AR/AP |
| Operador | Infra | Script / health | `smoke-fluxo-api.ps1`, `/health/db` |

### 4.2 O que **não** fazer

- Router de caixa importar diretamente SQL de `agent_runs` sem um caso de uso explícito (relatório pode usar **query em serviço de relatório** ou view).
- Paperclip acessar Postgres da Fluxo (sempre via API Fluxo com API key/HMAC).

### 4.3 Diagrama de composição (alto nível)

```mermaid
flowchart LR
  subgraph clients [Clientes]
    WN[web-next]
    AW[admin-web]
  end

  subgraph api [API Python FastAPI]
    M1[IAM]
    M2[Caixa]
    M3[AR futuro]
    M4[AP futuro]
    M5[RAG]
    M6[Agentes]
    M8[Tickets]
  end

  subgraph external [Externo]
    PC[Paperclip]
    PL[plugin bridge]
  end

  WN --> M1
  WN --> M2
  WN --> M5
  WN --> M6
  AW --> M1
  AW --> M6
  AW --> M8

  M6 -->|dispatch| PC
  PL -->|callback runs| M6
  PL -.-> PC

  M6 -->|retrievalContext| M5
  M3 -.->|liquidação| M2
  M4 -.->|pagamento| M2
```

---

## 5. Plano de entrega em fases (sólido e incremental)

### Fase A — Consolidação (curto prazo, baixo risco)

1. **Pacotes front-end por domínio** em `web-next`: `lib/domain/cashflow|rag|agents` + `features/cashflow` + composição M5+M6 em `features/integrations/RagAgentHandoffCard.tsx`; lista de chunks em `features/rag/RetrievedChunksList.tsx`.
2. **Camada de cliente API** por módulo: `lib/api/cashflow.ts`, `rag.ts`, `agents.ts`, `http.ts` (reexports estáveis).
3. **Documentar** `micro_area` e `category`: ver [vocabulario-micro-area-categoria.md](./vocabulario-micro-area-categoria.md) (evolução: settings por tenant).

### Fase B — AR/AP (médio prazo)

1. **Feito (repo):** migração `infra/docker/postgres/init/003_receivables_payables.sql` + script `apply-003-receivables-payables.ps1`; FKs opcionais a `documents` e `cash_transactions`.
2. **Feito:** routers `receivables.py` / `payables.py`, RBAC `receivables:{create,list,update}`, `payables:{create,list,update}` em `app/auth.py`.
3. **Front:** `lib/domain/receivables`, `lib/domain/payables`, `features/ar-ap/ArApPanel.tsx` na home.
4. **Feito:** presets `receivables-followup`, `payables-optimization` com `payload_template` enriquecido (`domain`, `moduleFocus`, `suggestedApis`); preset novo `liquidity-forecast-review` + `task_type` `liquidity_forecast_review`.

### Fase C — Conciliação e projeção

1. **Feito:** `GET .../cash-projection` + serviço compartilhado `app/services/cash_projection_compute.py`; tabela **`cash_forecasts`** (migração 004) + `POST/GET/DELETE .../forecasts`; UI com snapshots; doc `docs/integrations/paperclip-fluxo-read-apis.md` para tools de leitura no Paperclip.
2. **Feito (MVP):** tabela `bank_reconciliation_lines` (006), API + **combo** `POST .../match-combo-candidates` (soma de N linhas pendentes → candidatos no caixa) + **`POST .../match-batch`** (N→1 atômico), UI `ReconciliationPanel`, import CSV/OFX, candidatos (janela, texto, tolerância, **pg_trgm**), **PATCH match** com tolerância; preset `bank-reconciliation-assist`; doc tools Paperclip [`paperclip-conciliacao-tools.md`](../integrations/paperclip-conciliacao-tools.md); **plugin Paperclip** [`plugin-fluxo-reconciliation`](../../paperclip/packages/plugins/examples/plugin-fluxo-reconciliation) (tools HTTP). **Próximo:** orquestração automática no agente (playbook + políticas), tool opcional para `match-candidates` por linha.

### Fase D — Eventos assíncronos

1. **Feito:** outbox Postgres `domain_outbox` (migração 005) + `enqueue_domain_event` na API + consumo no **worker-python** (MVP: log + `processed_at`). Ver [domain-outbox.md](./domain-outbox.md).
2. **Feito (opcional):** `PUBLISH` Redis; **Streams**; **webhook** retries/DLQ + **`webhook_delivery_failures`** (007); **API** `GET .../webhook-delivery-failures` (tenant) e `GET /v1/platform/webhook-delivery-failures` (admin); **`POST /v1/platform/webhook-delivery-failures/{id}/replay`** (admin, reenvio manual do `event_snapshot`). Runbook stream: `redis-domain-outbox-stream-read.ps1`. **Pendente:** materializações / invalidação de cache, reprocessamento automático a partir da tabela de falhas.

---

## 6. Melhorias sobre o que já possuímos

| Item | Melhoria |
|------|----------|
| Home `web-next` | Separar UI em features; reutilizar componentes entre caixa e futuros dashboards AR/AP |
| API | Prefixos ou tags OpenAPI já existem; manter **um router por módulo** ao adicionar AR/AP |
| Agentes | Expandir `payload` de task com `domain: "cashflow"` e `entity_refs` tipados quando AR/AP existirem |
| Paperclip | Plugin já loga `fluxoAi`; tools futuras podem chamar novos endpoints sem mudar o bridge base |
| Docs | Este arquivo + ADR 0002; runbooks por módulo quando AR/AP entrarem |

---

## 7. Referências no repositório

- Blueprint: `BLUEPRINT-PLATAFORMA-FLUXO-AI.md`
- Integração agentes: `services/paperclip-integration/README.md`, `docs/integrations/paperclip-fluxo-callback.md`
- Regra Cursor: `.cursor/rules/projeto-fluxo-ai.mdc`
- Skill agente: `.agents/skills/paperclip-consumo-integracao/SKILL.md`
- Skill módulos caixa: `.agents/skills/modulos-fluxo-caixa-plataforma/SKILL.md`

---

## 8. Critérios de pronto por módulo (checklist)

- [ ] Rotas com RBAC e testes mínimos ou smoke documentado  
- [ ] `tenant_id` em todas as queries mutáveis  
- [ ] Auditoria para ações sensíveis (padrão já usado em cash e agentes)  
- [ ] Documentação em `docs/` ou `services/` atualizada  
- [ ] Sem dependência circular entre routers (lógica compartilhada em `app/services/` se necessário)  

---

*Última atualização: alinhado ao monorepo Fluxo AI + Paperclip empacotado em `paperclip/`.*
