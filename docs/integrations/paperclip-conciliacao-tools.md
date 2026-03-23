# Paperclip: tools HTTP para conciliação bancária (Fluxo API)

Complementa [`paperclip-fluxo-read-apis.md`](./paperclip-fluxo-read-apis.md). Use **Bearer** do usuário (login `POST /v1/auth/login`) e o `tenantId` do contexto do agente.

## Plugin Paperclip (instalável)

Pacote: **`paperclip/packages/plugins/examples/plugin-fluxo-reconciliation`** (`@paperclipai/plugin-fluxo-reconciliation`).

- Declara **3 tools** alinhadas a esta página: pendentes, combo, match-batch.
- Config da instância: `fluxoApiBase`, `bearerToken` (JWT Fluxo).
- Build: `pnpm --filter @paperclipai/plugin-fluxo-reconciliation build` (na raiz do repo `paperclip/`).
- README do plugin: [`plugin-fluxo-reconciliation/README.md`](../../paperclip/packages/plugins/examples/plugin-fluxo-reconciliation/README.md).

## Leitura e preview

| Método | Caminho | Notas |
|--------|---------|--------|
| GET | `/v1/tenants/{tenantId}/bank-reconciliation-lines?status_filter=pending` | Lista pendentes |
| GET | `.../bank-reconciliation-lines/{lineId}/match-candidates` | Query: `date_window_days`, `amount_tolerance`, `require_text_match`, `label_word_similarity_min`, `limit` |
| POST | `.../bank-reconciliation-lines/match-combo-candidates` | Corpo: `line_ids` (≥2) + mesmas opções numéricas; preview soma → candidatos no caixa |

## Mutação (RBAC `bank_reconciliation:match`)

| Método | Caminho | Corpo (JSON) |
|--------|---------|----------------|
| PATCH | `.../bank-reconciliation-lines/{lineId}/match` | `cash_transaction_id`, `amount_tolerance?` |
| POST | `.../bank-reconciliation-lines/match-batch` | Ver exemplo abaixo — **transação única** na API; todas as linhas devem estar `pending` e a **soma** dos valores deve casar com o lançamento de caixa (crédito↔inflow, débito↔outflow) |
| PATCH | `.../bank-reconciliation-lines/{lineId}/dismiss` | — |

## Exemplo `match-batch`

Arquivo de referência: `services/paperclip-integration/reconciliation-match-batch-body.example.json`.

```json
{
  "line_ids": [
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000002"
  ],
  "cash_transaction_id": "00000000-0000-4000-8000-000000000099",
  "amount_tolerance": 0.01
}
```

- `line_ids`: 2 a 25 UUIDs.
- `amount_tolerance`: opcional; alinhado ao match unitário e aos candidatos.

## Falhas de webhook (operador)

- Tenant: `GET /v1/tenants/{tenantId}/webhook-delivery-failures`
- Admin: `GET /v1/platform/webhook-delivery-failures`
- **Replay (admin):** `POST /v1/platform/webhook-delivery-failures/{failureId}/replay` — corpo opcional `{ "webhook_url": "..." }`; default `FLUXO_WEBHOOK_REPLAY_URL` na API. Ver [`domain-outbox.md`](../architecture/domain-outbox.md).

## Playbook

Preset `bank-reconciliation-assist` inclui `suggestedApis` com estas rotas (`PLAYBOOK_PRESET_PAYLOAD_EXTRAS` em `apps/api-python/app/routers/agents.py`).
