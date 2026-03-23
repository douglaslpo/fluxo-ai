-- Idempotência para POST /v1/agents/tasks/{id}/runs (header X-Fluxo-Idempotency-Key)

CREATE TABLE IF NOT EXISTS agent_run_idempotency (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_task_id UUID NOT NULL REFERENCES agent_tasks(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL CHECK (char_length(idempotency_key) >= 1 AND char_length(idempotency_key) <= 200),
  body_sha256 TEXT NOT NULL,
  agent_run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agent_task_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_agent_run_idempotency_tenant_created
  ON agent_run_idempotency (tenant_id, created_at DESC);
