#!/usr/bin/env bash
# Aplica seed-synthetic-demo.sql (tenant synthetic-marazul). Ver docs/data/synthetic-seed-overview.md
#
# Uso:
#   ./apply-seed-synthetic-demo.sh --docker-exec
#   DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai ./apply-seed-synthetic-demo.sh

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_PATH="${HERE}/seed-synthetic-demo.sql"
CONTAINER_NAME="${CONTAINER_NAME:-fluxoai-postgres}"
DB_USER="${DB_USER:-fluxoai}"
DB_NAME="${DB_NAME:-fluxoai}"
DATABASE_URL="${DATABASE_URL:-}"

USE_DOCKER_EXEC=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --docker-exec) USE_DOCKER_EXEC=1; shift ;;
    *) echo "Uso: $0 [--docker-exec]  (ou defina DATABASE_URL)" >&2; exit 1 ;;
  esac
done

[[ -f "$SQL_PATH" ]] || { echo "Ficheiro não encontrado: $SQL_PATH" >&2; exit 1; }

echo "Fluxo AI — seed sintético (synthetic-marazul)"

if [[ "$USE_DOCKER_EXEC" -eq 1 ]]; then
  docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 < "$SQL_PATH"
else
  [[ -n "${DATABASE_URL:-}" ]] || { echo "Defina DATABASE_URL ou use --docker-exec" >&2; exit 1; }
  command -v psql >/dev/null 2>&1 || { echo "psql não encontrado" >&2; exit 1; }
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL_PATH"
fi

# Senha de dev alinhada a admin@demo.com (migração 008) — necessária para POST /v1/auth/login
run_pw_update() {
  if [[ "$USE_DOCKER_EXEC" -eq 1 ]]; then
    docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 <<'EOSQL'
UPDATE users SET password_hash = '$2b$12$o9vqjpHhIGpRiYKpEOSVKuj5.klH2jlPJu9jq0v5qCe29TjNSxfY6'
WHERE email = 'synthetic.owner@fluxo.seed' AND (password_hash IS NULL OR password_hash = '');
EOSQL
  else
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'EOSQL'
UPDATE users SET password_hash = '$2b$12$o9vqjpHhIGpRiYKpEOSVKuj5.klH2jlPJu9jq0v5qCe29TjNSxfY6'
WHERE email = 'synthetic.owner@fluxo.seed' AND (password_hash IS NULL OR password_hash = '');
EOSQL
  fi
}
run_pw_update

echo "Seed concluído."
echo "Login: synthetic.owner@fluxo.seed / FluxoDemo!2025"
echo "Tenant slug: synthetic-marazul"
