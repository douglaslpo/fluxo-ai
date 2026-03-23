-- Cenários de projeção persistidos (Fase C). Idempotente.

CREATE TABLE IF NOT EXISTS cash_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  horizon_days INT NOT NULL CHECK (horizon_days >= 1 AND horizon_days <= 366),
  notes TEXT,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_forecasts_tenant_created
  ON cash_forecasts (tenant_id, created_at DESC);
