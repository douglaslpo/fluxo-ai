#!/usr/bin/env bash
# Aplica todas as migrações SQL do Fluxo AI em ordem (001 → última).
# Lista alinhada a apply-all-migrations.ps1 e MIGRATIONS.md.
#
# Uso:
#   ./apply-all-migrations.sh --docker-exec
#   DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai ./apply-all-migrations.sh
#
# Variáveis opcionais (modo --docker-exec):
#   CONTAINER_NAME (default: fluxoai-postgres)
#   DB_USER (default: fluxoai)
#   DB_NAME (default: fluxoai)

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INIT_DIR="${HERE}/init"

MIGRATIONS=(
  "001_init.sql"
  "002_agent_run_idempotency.sql"
  "003_receivables_payables.sql"
  "004_cash_forecasts.sql"
  "005_domain_outbox.sql"
  "006_bank_reconciliation_lines.sql"
  "007_pg_trgm_webhook_failures.sql"
  "008_registration_and_passwords.sql"
  "009_demo_admin_user.sql"
)

USE_DOCKER_EXEC=0
CONTAINER_NAME="${CONTAINER_NAME:-fluxoai-postgres}"
DB_USER="${DB_USER:-fluxoai}"
DB_NAME="${DB_NAME:-fluxoai}"
DATABASE_URL="${DATABASE_URL:-}"

usage() {
  echo "Uso: $0 [--docker-exec] [--container NOME] [--url postgresql://...]" >&2
  echo "  Sem flags: exige DATABASE_URL no ambiente ou --url." >&2
  echo "  --docker-exec: envia SQL via docker exec no container (recomendado após compose up)." >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --docker-exec) USE_DOCKER_EXEC=1; shift ;;
    --container) CONTAINER_NAME="$2"; shift 2 ;;
    --url) DATABASE_URL="$2"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "Argumento desconhecido: $1" >&2; usage ;;
  esac
done

apply_one() {
  local rel="$1"
  local sql_path="${INIT_DIR}/${rel}"
  if [[ ! -f "$sql_path" ]]; then
    echo "Erro: migração não encontrada: $sql_path" >&2
    exit 1
  fi
  echo ""
  echo ">>> Aplicando: $rel"
  if [[ "$USE_DOCKER_EXEC" -eq 1 ]]; then
    docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 < "$sql_path"
  else
    if [[ -z "$DATABASE_URL" ]]; then
      echo "Defina DATABASE_URL ou use --docker-exec." >&2
      exit 1
    fi
    if ! command -v psql >/dev/null 2>&1; then
      echo "psql não encontrado no PATH. Instale postgresql-client ou use --docker-exec." >&2
      exit 1
    fi
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$sql_path"
  fi
}

echo "Fluxo AI — aplicar todas as migrações (${#MIGRATIONS[@]} ficheiros)"

for f in "${MIGRATIONS[@]}"; do
  apply_one "$f"
done

echo ""
echo "Todas as migrações concluídas com sucesso."
