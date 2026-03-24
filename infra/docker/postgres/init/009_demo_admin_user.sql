-- Garante utilizador local admin@demo.com para login na UI (desenvolvimento).
-- Senha: FluxoDemo!2025 (mesmo bcrypt da 008). Idempotente.
-- Não sobrescreve password_hash já definido (bootstrap ou alteração manual).

INSERT INTO users (email, full_name, password_hash, is_active, is_platform_admin)
VALUES (
  'admin@demo.com',
  'Admin Demo',
  '$2b$12$o9vqjpHhIGpRiYKpEOSVKuj5.klH2jlPJu9jq0v5qCe29TjNSxfY6',
  TRUE,
  TRUE
)
ON CONFLICT (email) DO UPDATE SET
  password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash);
