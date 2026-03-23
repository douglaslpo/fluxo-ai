-- Fase D: fila de eventos de dominio (outbox em Postgres). Consumida pelo worker-python.

CREATE TABLE IF NOT EXISTS domain_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  process_attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  CONSTRAINT ux_domain_outbox_dedup UNIQUE (tenant_id, event_type, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_domain_outbox_pending
  ON domain_outbox (created_at)
  WHERE processed_at IS NULL;
