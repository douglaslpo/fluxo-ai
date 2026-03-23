# Conciliação bancária (MVP)

## Modelo

- Tabela `bank_reconciliation_lines` (migração **006**).
- **Valor positivo** = crédito no extrato → deve casar com `cash_transactions` tipo **`inflow`** e **mesmo valor**.
- **Valor negativo** = débito → casar com **`outflow`** e valor **absoluto** igual.

## API

| Método | Caminho |
|--------|---------|
| POST | `/v1/tenants/{id}/bank-reconciliation-lines` |
| POST | `.../bank-reconciliation-lines/import-csv` — `multipart/form-data`, campo `file` (UTF-8); cabeçalhos: data (`posted_at`/`data`/`date`), valor (`amount`/`valor`), descrição (`label`/`descricao`/…); resposta `{ created, parse_errors[] }` |
| POST | `.../bank-reconciliation-lines/import-ofx` — `multipart/form-data`, campo `file` (UTF-8 ou Latin-1); transações `STMTTRN` (`TRNAMT`, `DTPOSTED`/`DTUSER`, `NAME`/`MEMO`, `FITID`) |
| GET | `...?status_filter=pending` |
| GET | `.../{lineId}/match-candidates` — query: `date_window_days`, `amount_tolerance`, `label_word_similarity_min` (pg_trgm / migr. **007**), `require_text_match`, `limit` |
| POST | `.../bank-reconciliation-lines/match-combo-candidates` — corpo `{ "line_ids": ["uuid", ...] }` (mín. 2), mesmas opções numéricas que candidatos por linha; soma dos valores das linhas **pendentes**; data de referência = maior `posted_at`; resposta inclui `combined_amount`, `candidates[]` |
| POST | `.../bank-reconciliation-lines/match-batch` — corpo `{ "line_ids": [...] }` (2–25), `cash_transaction_id`, `amount_tolerance?`; **transação única**: todas as linhas ficam `matched` com o **mesmo** lançamento de caixa se a soma bater (crédito↔inflow, débito↔outflow) |
| GET | `/v1/tenants/{id}/webhook-delivery-failures` — falhas de entrega de webhook do tenant (migr. **007**); RBAC `webhook_failures:list` |
| GET | `/v1/platform/webhook-delivery-failures` — todas as falhas (filtro `tenant_id` opcional); apenas **admin da plataforma** |
| POST | `/v1/platform/webhook-delivery-failures/{failureId}/replay` — corpo opcional `{ "webhook_url": "..." }`; reenvia `event_snapshot`; default `FLUXO_WEBHOOK_REPLAY_URL` (+ Bearer/HMAC opcionais na API) — **admin** |
| PATCH | `.../{lineId}/match` corpo `{ "cash_transaction_id": "uuid", "amount_tolerance"?: número }` — tolerância opcional (0–10), alinhada à busca de candidatos |
| PATCH | `.../{lineId}/dismiss` |

RBAC: `bank_reconciliation:{create,list,match,dismiss}` — ver `app/auth.py`.

## Eventos

Após match/dismiss, grava-se `domain_outbox` (`cashflow.bank_line.matched` / `.dismissed`) quando a tabela 005 existir. No **`match-batch`**, um evento **por linha** com `payload.batch_match: true`. Após import CSV em lote: `cashflow.bank_lines.imported` (um evento por requisição, `resource_id` do batch).

## Front

- `lib/domain/reconciliation`, `features/reconciliation/ReconciliationPanel.tsx`.

## Playbook

Preset `bank-reconciliation-assist` (`/v1/playbook-presets`) com `suggestedApis` para estas rotas + listagem de caixa.

## Paperclip

Plugin com tools HTTP: `paperclip/packages/plugins/examples/plugin-fluxo-reconciliation` — ver [`paperclip-conciliacao-tools.md`](../integrations/paperclip-conciliacao-tools.md).

## Operação

```powershell
.\infra\docker\postgres\apply-006-bank-reconciliation.ps1
```
