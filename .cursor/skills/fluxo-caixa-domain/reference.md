# Referência rápida — módulos × arquivos

| Conceito | API / domínio (exemplos) | UI web-next |
|----------|---------------------------|-------------|
| Caixa realizado | `cash_transactions`, `financial-summary` | `CashflowPanel` |
| AR/AP | `receivables`, `payables` | `ArApPanel` |
| Projeção | `cash-projection`, `cash_forecasts` | `CashProjectionPanel` |
| Conciliação | `bank_reconciliation_*` | `ReconciliationPanel` |
| Documentos / contexto | `rag/retrieve` | `RagAgentHandoffCard`, `RetrievedChunksList` |
| Copiloto tesouraria (IA) | presets `cashflow-realized-ai`, `cashflow-projected-ai`; `agent_key` `treasury-ai-copilot` | `/fluxo-real-ia`, `/fluxo-projetado-ia`, `TreasuryAiCopilotPanel` |
| Agentes / Paperclip | `agents/tasks`, dispatch, runs | `/agentes` |

**Seed de agentes Paperclip (Cursor CLI):** `docs/operations/fluxo-paperclip-agentes-cursor-seed.json`, skill `.agents/skills/fluxo-paperclip-agent-factory/SKILL.md`.

**Admin plataforma** (tickets, auditoria, custos LLM): `apps/admin-web` — não misturar com jornada do cliente na home.
