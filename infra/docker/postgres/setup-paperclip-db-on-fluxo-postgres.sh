#!/usr/bin/env bash
# Cria role + base `paperclip` no mesmo PostgreSQL do Fluxo (tipicamente 127.0.0.1:5432).
# Depois use em paperclip/.env: DATABASE_URL=postgres://paperclip:paperclip@127.0.0.1:5432/paperclip
#
# Uso (Postgres do Docker Fluxo — superuser = fluxoai):
#   ./setup-paperclip-db-on-fluxo-postgres.sh
#
# Postgres nativo com user postgres:
#   PGSUPERURL=postgresql://postgres:postgres@127.0.0.1:5432/postgres ./setup-paperclip-db-on-fluxo-postgres.sh
#
# Com docker exec no container:
#   docker exec -i fluxoai-postgres psql -U fluxoai -d postgres -v ON_ERROR_STOP=1 < setup-paperclip-db-on-fluxo-postgres.sql
#   docker exec -i fluxoai-postgres psql -U fluxoai -d postgres -c "CREATE DATABASE paperclip OWNER paperclip;"  # se ainda não existir

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_ROLE="${HERE}/setup-paperclip-db-on-fluxo-postgres.sql"

PGSUPERURL="${PGSUPERURL:-postgresql://fluxoai:fluxoai@127.0.0.1:5432/postgres}"

if [[ ! -f "$SQL_ROLE" ]]; then
  echo "Ficheiro não encontrado: $SQL_ROLE" >&2
  exit 1
fi

command -v psql >/dev/null 2>&1 || { echo "Instale postgresql-client (psql)." >&2; exit 1; }

echo "A criar role paperclip (SQL)..."
psql "$PGSUPERURL" -v ON_ERROR_STOP=1 -f "$SQL_ROLE"

echo "A criar base paperclip (se não existir)..."
if psql "$PGSUPERURL" -tAc "SELECT 1 FROM pg_database WHERE datname = 'paperclip'" | grep -q 1; then
  echo "Base paperclip já existe."
else
  psql "$PGSUPERURL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE paperclip OWNER paperclip;"
  echo "Base paperclip criada."
fi

echo "A garantir privilégios em public na base paperclip..."
PAPERCLIP_ADMIN_URL="${PAPERCLIP_ADMIN_URL:-postgresql://fluxoai:fluxoai@127.0.0.1:5432/paperclip}"
psql "$PAPERCLIP_ADMIN_URL" -v ON_ERROR_STOP=1 -c "GRANT ALL ON SCHEMA public TO paperclip;"

echo ""
echo "Paperclip: DATABASE_URL=postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"
echo "Depois: cd paperclip && pnpm db:migrate"
