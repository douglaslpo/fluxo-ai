-- ---------------------------------------------------------------------------
-- Paperclip no mesmo Postgres que o Fluxo (porta 5432, ex.: container fluxoai-postgres)
-- Cria role `paperclip` / senha `paperclip`. A base `paperclip` é criada pelo .sh (CREATE DATABASE
-- não pode ir neste ficheiro dentro de transação em alguns fluxos).
-- ---------------------------------------------------------------------------
-- Executar como superuser (no Docker Fluxo o utilizador é em geral `fluxoai` com superuser).
--
--   psql "postgresql://fluxoai:fluxoai@127.0.0.1:5432/postgres" -v ON_ERROR_STOP=1 -f setup-paperclip-db-on-fluxo-postgres.sql
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'paperclip') THEN
    CREATE ROLE paperclip LOGIN PASSWORD 'paperclip';
  ELSE
    ALTER ROLE paperclip WITH LOGIN PASSWORD 'paperclip';
  END IF;
END
$$;
