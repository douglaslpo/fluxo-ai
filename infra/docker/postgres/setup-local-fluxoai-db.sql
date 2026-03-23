-- ---------------------------------------------------------------------------
-- Postgres local: garantir role `fluxoai` (senha fluxoai) e base `fluxoai`
-- ---------------------------------------------------------------------------
-- Executar como SUPERUSER: utilizador `postgres`, senha `postgres` (ajuste se for diferente).
--
-- PowerShell (exemplo):
--   $env:PGPASSWORD = "postgres"
--   psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -f setup-local-fluxoai-db.sql
--
-- Se a base `fluxoai` AINDA NAO EXISTE, crie-a manualmente uma vez:
--   CREATE DATABASE fluxoai OWNER fluxoai;
--
-- Ou use o script: .\setup-local-postgres.ps1 (na mesma pasta)
--
-- Migracoes (como fluxoai):
--   $env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
--   .\apply-all-migrations.ps1
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fluxoai') THEN
    CREATE ROLE fluxoai LOGIN PASSWORD 'fluxoai';
  ELSE
    ALTER ROLE fluxoai WITH LOGIN PASSWORD 'fluxoai';
  END IF;
END
$$;
