# Mapeamento: narrativa de produto × MVP Fluxo AI

Referência rápida para não **prometer** no marketing o que ainda não está no código.

## Realizado

| Narrativa cliente | Estado no monorepo |
|-------------------|-------------------|
| Livro de caixa / movimentações | ✅ `cash_transactions`, `financial-summary`, `CashflowPanel` |
| Títulos AR/AP | ✅ `receivables`, `payables`, `ArApPanel` |
| Conciliação banco × livro | ✅ MVP `bank_reconciliation_*`, `ReconciliationPanel` |
| IA classifica 100% sozinha | ⚠️ Regras + candidatos + match; aprendizado contínuo = roadmap |
| Integração ERP/banco em tempo real | 🔜 integrações específicas por cliente |

## Projetado

| Narrativa cliente | Estado no monorepo |
|-------------------|-------------------|
| Saldo + AR/AP no horizonte | ✅ `cash-projection`, `CashProjectionPanel` |
| Cenários salvos | ✅ `cash_forecasts` + UI (com migrações aplicadas) |
| ML com notícias/mercado | 🔜 não é o motor atual (indicativo sobre dados cadastrados) |
| Alertas “saldo negativo dia X” | 🔜 pode combinar projeção + jobs; não assumir pronto |

## IA / Assistente

| Narrativa | Estado |
|-----------|--------|
| Busca em documentos (RAG) | ✅ retrieval por tenant |
| Tarefas para agentes / Paperclip | ✅ tasks, dispatch, plugin, callback |
| Playbooks / especialistas múltiplos | ✅ API + admin; evolução contínua |
| “Aprende com todos os tenants” | ❌ **Proibido misturar dados entre tenants.** Aprendizado é **por tenant** ou **modelo global sem dados identificáveis**, conforme política de privacidade. |
