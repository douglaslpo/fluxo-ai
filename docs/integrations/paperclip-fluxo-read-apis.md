# Paperclip / agentes: leitura da API Fluxo (AR, AP, projeção, cenários)

O plugin [`plugin-fluxo-ai-bridge`](../../paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge) cobre **callback** de runs (`POST .../runs`). Para **consultar** dados de fluxo de caixa no agente, use ferramentas HTTP outbound do Paperclip ou o plugin dedicado **[`plugin-fluxo-treasury-read`](../../paperclip/packages/plugins/examples/plugin-fluxo-treasury-read)** (tools `treasury-*` para `treasury-ai-copilot`) com **Bearer JWT** (`POST /v1/auth/login`) na configuração da instância.

## Endpoints úteis (tenant escopado)

Substitua `{tenantId}` e use header `Authorization: Bearer <token>` (mesmo token do login `POST /v1/auth/login`).

| Método | Caminho | Uso |
|--------|---------|-----|
| GET | `/v1/tenants/{tenantId}/financial-summary` | Totais de caixa |
| GET | `/v1/tenants/{tenantId}/cash-projection?horizon_days=30` | Agregado caixa + AR/AP |
| GET | `/v1/tenants/{tenantId}/receivables` | Títulos a receber |
| GET | `/v1/tenants/{tenantId}/payables` | Títulos a pagar |
| GET | `/v1/tenants/{tenantId}/forecasts` | Lista de cenários salvos |
| GET | `/v1/tenants/{tenantId}/forecasts/{id}` | Snapshot JSON de um cenário |
| POST | `/v1/tenants/{tenantId}/forecasts` | Grava cenário (corpo: `title`, `horizon_days`, `notes?`) |
| GET | `/v1/tenants/{tenantId}/bank-reconciliation-lines` | Linhas de extrato (conciliação) |
| POST | `/v1/tenants/{tenantId}/bank-reconciliation-lines` | Nova linha de extrato |
| POST | `.../bank-reconciliation-lines/import-csv` | Import em lote (`multipart/form-data`, campo `file`) |
| POST | `.../bank-reconciliation-lines/import-ofx` | Import OFX (`STMTTRN`) |
| GET | `.../bank-reconciliation-lines/{lineId}/match-candidates` | Sugestões (`date_window_days`, `amount_tolerance`, `label_word_similarity_min` / pg_trgm, `require_text_match`, `limit`) |
| POST | `.../bank-reconciliation-lines/match-combo-candidates` | Preview multi-linha (soma → candidatos no caixa) |
| POST | `.../bank-reconciliation-lines/match-batch` | Match atômico N linhas → um `cash_transaction_id` (2–25 IDs) |
| GET | `.../webhook-delivery-failures` | Falhas de webhook do tenant (007) |
| GET | `/v1/platform/webhook-delivery-failures` | Falhas globais (admin plataforma) |
| POST | `/v1/platform/webhook-delivery-failures/{failureId}/replay` | Reenvia `event_snapshot` (admin; ver `FLUXO_WEBHOOK_REPLAY_*`) |
| PATCH | `.../bank-reconciliation-lines/{lineId}/match` | Vincula a `cash_transaction_id` |
| PATCH | `.../bank-reconciliation-lines/{lineId}/dismiss` | Dispensa linha |

## Exemplo cURL (projeção)

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:8000/v1/tenants/$TENANT_ID/cash-projection?horizon_days=30"
```

## Alinhamento com playbooks

Playbooks criados via `POST .../playbooks/from-preset/{key}` incluem em `payload_template` o campo `suggestedApis` (ver `PLAYBOOK_PRESET_PAYLOAD_EXTRAS` em `apps/api-python/app/routers/agents.py`). O modelo pode mapear cada entrada para uma tool HTTP com o mesmo `tenantId` do contexto (`payload.fluxoAi.tenantId` no wakeup).

## Segurança

- Não embutir tokens permanentes em prompts; preferir **sessão curta** ou **OAuth** quando disponível.
- Rotas de mutação (`POST`/`PATCH`/`DELETE`) exigem RBAC por papel no tenant — ver `app/auth.py` (`ACTION_ROLES`).

## Eventos de domínio (assíncrono)

Mudanças em caixa/AR/AP geram linhas em `domain_outbox`; o worker marca `processed_at` e pode publicar no **Redis Pub/Sub** (`fluxo.domain.outbox` por padrão), na **Redis Stream** (`FLUXO_REDIS_STREAM_KEY` / `XADD`) e/ou enviar **webhook HTTP** (`FLUXO_DOMAIN_OUTBOX_WEBHOOK_URL`, assinatura HMAC opcional). Ver [`domain-outbox.md`](../architecture/domain-outbox.md) e `services/paperclip-integration/redis-domain-outbox-stream-read.ps1`.

## Ver também

- [`../fluxo-de-caixa/agente-treasury-ai-copilot.md`](../fluxo-de-caixa/agente-treasury-ai-copilot.md) — contrato do copiloto + presets `cashflow-realized-ai` / `cashflow-projected-ai`
- [`paperclip-conciliacao-tools.md`](./paperclip-conciliacao-tools.md) — match em lote e operação de conciliação (+ plugin `plugin-fluxo-reconciliation`)
- [`paperclip-fluxo-callback.md`](./paperclip-fluxo-callback.md)
- [`services/paperclip-integration/README.md`](../../services/paperclip-integration/README.md)
