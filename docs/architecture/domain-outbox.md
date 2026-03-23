# Outbox de eventos de domínio (Fase D)

## Objetivo

Desacoplar efeitos colaterais (cache, notificações, integrações) das transações HTTP da API, usando uma **fila em PostgreSQL** consumida pelo `worker-python`.

## Tabela

- `domain_outbox` (migração `005_domain_outbox.sql`)
- Colunas principais: `tenant_id`, `event_type`, `resource_type`, `resource_id`, `payload` (JSONB), `processed_at`, `process_attempts`, `last_error`
- **Idempotência de publicação:** `UNIQUE (tenant_id, event_type, resource_id)` + `ON CONFLICT DO NOTHING` no insert

## Eventos emitidos (MVP)

| `event_type` | Quando |
|--------------|--------|
| `cashflow.cash_transaction.created` | POST caixa |
| `cashflow.receivable.created` / `.settled` / `.cancelled` | AR |
| `cashflow.payable.created` / `.paid` / `.cancelled` | AP |
| `cashflow.forecast.saved` | POST cenário persistido |
| `cashflow.bank_line.matched` | PATCH conciliação extrato ↔ caixa |
| `cashflow.bank_line.dismissed` | Linha de extrato dispensada |
| `cashflow.bank_lines.imported` | POST import CSV/OFX de linhas de extrato (lote) |

## API

- `app/services/domain_outbox.py` → `enqueue_domain_event(...)` na mesma conexão/transação do request.
- Se a tabela não existir, o enqueue **ignora** (compatibilidade com DBs antigos); produção deve aplicar a migração 005.

## Worker

- `apps/worker-python/worker/main.py` → `process_domain_outbox_events` antes do loop de `ingestion_jobs`.
- Após **commit** no Postgres: log + `processed_at = NOW()` + opcional **`PUBLISH` Redis** + opcional **webhook HTTP**.

### Redis Pub/Sub (opcional)

- Variáveis no processo do worker: `FLUXO_REDIS_URL` (ex. `redis://localhost:6379/0`), `FLUXO_REDIS_PUBSUB_CHANNEL` (default `fluxo.domain.outbox`).
- Implementação: `apps/worker-python/worker/outbox_redis.py`.
- Payload JSON (string na mensagem): `outbox_id`, `tenant_id`, `event_type`, `resource_type`, `resource_id`, `payload` (objeto).
- Se `FLUXO_REDIS_URL` estiver vazia, nada é publicado.
- **Stream (opcional):** `FLUXO_REDIS_STREAM_KEY` (ex. `fluxo.domain.outbox.stream`) — após o `PUBLISH`, o worker também executa `XADD` com campo `payload` (mesmo JSON string); consumidores usam `XREAD` / `XREADGROUP`.
- Falha de Redis **não** desfaz o outbox (evento já está `processed_at`); apenas log — para entrega forte, preferir Streams + grupos ou fila dedicada.

Teste local: `services/paperclip-integration/redis-domain-outbox-subscribe.ps1` ou `redis-cli SUBSCRIBE fluxo.domain.outbox`.

Stream (leitura de exemplo): `services/paperclip-integration/redis-domain-outbox-stream-read.ps1`.

### Webhook HTTP (opcional)

- Variáveis no worker: `FLUXO_DOMAIN_OUTBOX_WEBHOOK_URL` — `POST` com `Content-Type: application/json` e o **mesmo JSON** do Pub/Sub (`outbox_id`, `tenant_id`, `event_type`, `resource_type`, `resource_id`, `payload`).
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_BEARER` — opcional; envia `Authorization: Bearer …`.
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_SECRET` — opcional; corpo UTF-8 assinado com **HMAC-SHA256** e header `X-Fluxo-Signature: sha256=<hex>` (o receptor deve recalcular e comparar).
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_INCLUDE_PREFIXES` — opcional; vírgulas; filtra por prefixo de `event_type` (ex.: `cashflow.bank_line,cashflow.bank_lines`). Vazio = todos.
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_TIMEOUT_SEC` — default `15`.
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_MAX_ATTEMPTS` — tentativas ao URL principal (default `3`, mínimo `1`); entre tentativas aplica **backoff exponencial** com base em `FLUXO_DOMAIN_OUTBOX_WEBHOOK_RETRY_BACKOFF_SEC` (default `1` s).
- `FLUXO_DOMAIN_OUTBOX_WEBHOOK_DLQ_URL` — opcional; se todas as tentativas falharem, `POST` de envelope JSON `delivery_failed`, `attempts`, `last_error`, `event` (mesmo schema do payload normal), com **nova** assinatura HMAC se `WEBHOOK_SECRET` estiver definido.
- Falha de rede ou HTTP **não** reverte o outbox (evento já marcado processado); apenas log no worker.

Implementação: `apps/worker-python/worker/outbox_webhook.py`; payload canônico em `worker/domain_outbox_payload.py` (reutilizado por Redis).

### Persistência de falhas de webhook (opcional)

- Tabela **`webhook_delivery_failures`** (migração **`007_pg_trgm_webhook_failures.sql`**) — gravada quando o endpoint principal esgota as tentativas **e** (não há DLQ **ou** o DLQ também falha). Campos: `outbox_id`, `tenant_id`, `event_type`, `attempts`, `last_error`, `dlq_error`, `primary_webhook_host`, `event_snapshot` (JSONB).
- Script: `infra/docker/postgres/apply-007-pg-trgm-webhook-failures.ps1`.
- Desligar gravação: `FLUXO_DOMAIN_OUTBOX_WEBHOOK_PERSIST_FAILURES=0`.
- O mesmo arquivo SQL habilita **`CREATE EXTENSION pg_trgm`** (usado pela API de conciliação para `word_similarity`).

### API de consulta (falhas)

- **Tenant:** `GET /v1/tenants/{tenantId}/webhook-delivery-failures?limit=50` — RBAC `webhook_failures:list` (owner/manager/analyst/support).
- **Plataforma:** `GET /v1/platform/webhook-delivery-failures?tenant_id=<uuid opcional>&limit=100` — apenas usuário com `is_platform_admin`.

### Replay manual (API Python)

- **Admin:** `POST /v1/platform/webhook-delivery-failures/{failureId}/replay` — corpo JSON opcional `{ "webhook_url": "https://..." }`. Se omitido, usa `FLUXO_WEBHOOK_REPLAY_URL` na API.
- Opcionais na API: `FLUXO_WEBHOOK_REPLAY_BEARER`, `FLUXO_WEBHOOK_REPLAY_HMAC_SECRET` (mesmo formato de assinatura do worker: `X-Fluxo-Signature: sha256=<hex>`).
- Implementação: `app/services/webhook_http_delivery.py` + `app/routers/webhook_failures.py`.

### Próximo

- Invalidação de cache/materializações, **conciliação** automática consumindo stream/webhook, retries de reprocessamento automático a partir da tabela de falhas.

## Operação

```powershell
.\infra\docker\postgres\apply-005-domain-outbox.ps1
```

## Ver também

- [modulos-fluxo-caixa-composicao.md](./modulos-fluxo-caixa-composicao.md) — Fase D
- [paperclip-fluxo-read-apis.md](../integrations/paperclip-fluxo-read-apis.md)
