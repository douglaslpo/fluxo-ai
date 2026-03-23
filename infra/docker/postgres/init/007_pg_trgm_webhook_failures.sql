-- Extensao pg_trgm (similaridade de texto) + registro de falhas de entrega de webhook (Fase D).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS webhook_delivery_failures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  outbox_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  attempts INT NOT NULL,
  last_error TEXT NOT NULL,
  dlq_error TEXT,
  primary_webhook_host TEXT,
  event_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_webhook_delivery_failures_tenant_created
  ON webhook_delivery_failures (tenant_id, created_at DESC);
