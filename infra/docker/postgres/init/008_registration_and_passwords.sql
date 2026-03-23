-- Senhas (bcrypt), conta ativa e fila de cadastro com aprovação do admin global.
-- Senha de desenvolvimento para admin@demo.com e alinhamento ao seed sintético: FluxoDemo!2025

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN users.password_hash IS 'bcrypt; NULL = login por senha indisponível até definir';
COMMENT ON COLUMN users.is_active IS 'FALSE bloqueia sessões novas e validação em get_current_user';

-- Conveniência local: primeiro utilizador demo com senha conhecida (só onde ainda NULL)
UPDATE users
SET password_hash = '$2b$12$o9vqjpHhIGpRiYKpEOSVKuj5.klH2jlPJu9jq0v5qCe29TjNSxfY6'
WHERE email = 'admin@demo.com' AND password_hash IS NULL;

CREATE TABLE IF NOT EXISTS registration_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registration_requests_status ON registration_requests (status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_registration_requests_email_pending
  ON registration_requests (lower(email))
  WHERE status = 'pending';
