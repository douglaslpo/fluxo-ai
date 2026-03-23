-- Linhas de extrato / conciliacao bancaria (MVP). Valor positivo = credito na conta; negativo = debito.

CREATE TABLE IF NOT EXISTS bank_reconciliation_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount <> 0),
  posted_at TIMESTAMPTZ NOT NULL,
  external_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'dismissed')),
  cash_transaction_id UUID REFERENCES cash_transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bank_recon_tenant_status
  ON bank_reconciliation_lines (tenant_id, status, posted_at DESC);
