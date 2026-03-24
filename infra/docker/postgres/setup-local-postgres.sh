#!/usr/bin/env bash
# Cria a base fluxoai e o utilizador fluxoai no PostgreSQL local (Linux/macOS).
# Executa como superuser (por defeito postgres/postgres em 127.0.0.1:5432).
#
# Uso:
#   ./setup-local-postgres.sh
#   PGSUPERURL=postgresql://postgres:SENHA@127.0.0.1:5432/postgres ./setup-local-postgres.sh
#
# Depois:
#   DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai ./apply-all-migrations.sh

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PGSUPERURL="${PGSUPERURL:-postgresql://postgres:postgres@127.0.0.1:5432/postgres}"

if ! command -v psql >/dev/null 2>&1; then
  echo "psql não encontrado. Instale o cliente PostgreSQL (ex.: sudo apt install postgresql-client)." >&2
  exit 1
fi

echo "A aplicar role fluxoai (setup-local-fluxoai-db.sql)..."
psql "$PGSUPERURL" -v ON_ERROR_STOP=1 -f "${HERE}/setup-local-fluxoai-db.sql"

echo "A verificar / criar base de dados fluxoai..."
if psql "$PGSUPERURL" -tAc "SELECT 1 FROM pg_database WHERE datname = 'fluxoai'" | grep -q 1; then
  echo "Base fluxoai já existe (dados mantidos)."
else
  psql "$PGSUPERURL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE fluxoai OWNER fluxoai;"
  echo "Base fluxoai criada."
fi

echo "A garantir OWNER da BD fluxoai = fluxoai..."
psql "$PGSUPERURL" -v ON_ERROR_STOP=1 -c "ALTER DATABASE fluxoai OWNER TO fluxoai;"

echo "A instalar extensões na BD fluxoai (como superuser)..."
# Mesmo utilizador/senha do superuser, BD destino fluxoai
case "$PGSUPERURL" in
  */postgres|*/postgres/*) ;;
  *)
    echo "PGSUPERURL deve apontar à base de sistema (ex.: .../postgres)." >&2
    exit 1
    ;;
esac
FLUXO_SUPER_ON_FLUXO="${PGSUPERURL%/postgres}/fluxoai"
psql "$FLUXO_SUPER_ON_FLUXO" -v ON_ERROR_STOP=1 -f "${HERE}/setup-local-postgres-extensions.sql"

echo ""
echo "Seguinte: migrações"
echo "  export DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
echo "  ./apply-all-migrations.sh"
