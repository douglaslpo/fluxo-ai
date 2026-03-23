# Features (`web-next`)

Componentes e fluxos de UI agrupados por **domínio**, alinhados a `docs/architecture/modulos-fluxo-caixa-composicao.md`:

| Pasta | Conteúdo | API / lib |
|-------|----------|-----------|
| `cashflow/` | Painel M2 (lançamentos + resumo) | `lib/domain/cashflow` ou `lib/api/cashflow` |
| `rag/` | Apresentação de chunks (`RetrievedChunksList`) | tipos em `lib/domain/rag` |
| `integrations/` | Composição **M5 + M6** na home (`RagAgentHandoffCard`) | `lib/domain/rag` + `lib/domain/agents` |
| `ar-ap/` | **M3 + M4** títulos AR/AP (`ArApPanel`) | `lib/domain/receivables`, `lib/domain/payables` |
| `projection/` | **Fase C** liquidez + cenários (`CashProjectionPanel`) | `lib/domain/cash-projection`, `lib/domain/forecasts` |
| `reconciliation/` | Conciliação extrato ↔ caixa (`ReconciliationPanel`) | `lib/domain/reconciliation` |

Imports estáveis preferidos: `lib/api/cashflow`, `lib/api/rag`, `lib/api/agents`, `lib/api/http` (`ApiResult`, `bearerHeaders`).

A home (`app/page.tsx`) apenas compõe **IAM (inline)** + `CashflowPanel` + `RagAgentHandoffCard` + status + lista de chunks.
