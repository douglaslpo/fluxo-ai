#!/usr/bin/env bash
# Sobe infra Docker (Postgres, Redis, MinIO), espera o Postgres e aplica todas as migrações.
# Equivalente a scripts/fluxo-local-iniciar.ps1 (Linux/macOS).
#
# Uso (na raiz do repositório):
#   ./scripts/fluxo-local-iniciar.sh
#   ./scripts/fluxo-local-iniciar.sh --migrations-only
#   ./scripts/fluxo-local-iniciar.sh --skip-migrations
#   ./scripts/fluxo-local-iniciar.sh --redis-minio-only
#   ./scripts/fluxo-local-iniciar.sh --with-api
#
# --redis-minio-only: só sobe Redis e MinIO no Docker (use com PostgreSQL nativo em 127.0.0.1:5432).
# --migrations-only: só aplica SQL; com DATABASE_URL usa psql, senão usa docker exec no container Postgres.
#   (Não combine --redis-minio-only com --migrations-only — use só --migrations-only, ou exporte DATABASE_URL.)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${REPO_ROOT}/infra/docker/docker-compose.yml"
APPLY_ALL="${REPO_ROOT}/infra/docker/postgres/apply-all-migrations.sh"

SKIP_MIGRATIONS=0
MIGRATIONS_ONLY=0
REDIS_MINIO_ONLY=0
WITH_API=0
TEMPO_ESPERA="${TEMPO_ESPERA:-60}"
CONTAINER_NAME="${CONTAINER_NAME:-fluxoai-postgres}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-migrations) SKIP_MIGRATIONS=1; shift ;;
    --migrations-only) MIGRATIONS_ONLY=1; shift ;;
    --redis-minio-only) REDIS_MINIO_ONLY=1; shift ;;
    --with-api) WITH_API=1; shift ;;
    -h|--help)
      grep '^#' "$0" | grep -v '^#!/' | sed 's/^# //' | sed 's/^#//' | head -40
      exit 0
      ;;
    *) echo "Argumento desconhecido: $1" >&2; exit 1 ;;
  esac
done

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Compose não encontrado: $COMPOSE_FILE" >&2
  exit 1
fi

wait_postgres_ready() {
  local end=$(( $(date +%s) + TEMPO_ESPERA ))
  echo "A aguardar Postgres ($CONTAINER_NAME)..."
  while (( $(date +%s) < end )); do
    if docker exec "$CONTAINER_NAME" pg_isready -U fluxoai -d fluxoai >/dev/null 2>&1; then
      echo "Postgres pronto."
      return 0
    fi
    sleep 2
  done
  echo "Timeout: Postgres não respondeu em ${TEMPO_ESPERA}s. Verifique: docker ps, docker logs $CONTAINER_NAME" >&2
  exit 1
}

if [[ "$MIGRATIONS_ONLY" -eq 0 ]]; then
  command -v docker >/dev/null 2>&1 || { echo "docker não está no PATH." >&2; exit 1; }

  echo "=== Fluxo AI — ambiente local ==="
  echo "Repo: $REPO_ROOT"

  pushd "$(dirname "$COMPOSE_FILE")" >/dev/null
  if [[ "$REDIS_MINIO_ONLY" -eq 1 ]]; then
    echo "Docker Compose up (-d): apenas redis e minio..."
    docker compose -f "$(basename "$COMPOSE_FILE")" up -d redis minio
  else
    echo "Docker Compose up (-d): postgres, redis, minio..."
    docker compose -f "$(basename "$COMPOSE_FILE")" up -d postgres redis minio
    wait_postgres_ready
  fi
  popd >/dev/null
fi

if [[ "$SKIP_MIGRATIONS" -eq 0 ]]; then
  if [[ ! -x "$APPLY_ALL" ]] && [[ ! -f "$APPLY_ALL" ]]; then
    echo "Script de migrações não encontrado: $APPLY_ALL" >&2
    exit 1
  fi
  chmod +x "$APPLY_ALL" 2>/dev/null || true
  echo "Aplicar todas as migrações SQL..."
  # --migrations-only tem prioridade: DSN nativo ou container (ignora --redis-minio-only neste passo)
  if [[ "$MIGRATIONS_ONLY" -eq 1 ]]; then
    if [[ -n "${DATABASE_URL:-}" ]]; then
      (cd "$(dirname "$APPLY_ALL")" && DATABASE_URL="$DATABASE_URL" ./apply-all-migrations.sh)
    else
      (cd "$(dirname "$APPLY_ALL")" && CONTAINER_NAME="$CONTAINER_NAME" ./apply-all-migrations.sh --docker-exec)
    fi
  elif [[ "$REDIS_MINIO_ONLY" -eq 1 ]]; then
    if [[ -z "${DATABASE_URL:-}" ]]; then
      echo "Com --redis-minio-only (e Docker já subiu só Redis/MinIO), defina DATABASE_URL para o Postgres nativo, ex.:" >&2
      echo "  export DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai" >&2
      exit 1
    fi
    (cd "$(dirname "$APPLY_ALL")" && DATABASE_URL="$DATABASE_URL" ./apply-all-migrations.sh)
  else
    (cd "$(dirname "$APPLY_ALL")" && CONTAINER_NAME="$CONTAINER_NAME" ./apply-all-migrations.sh --docker-exec)
  fi
fi

echo ""
echo "Infra + BD: OK."
cat <<EOF

Próximos passos:
  0) Env API:  cp apps/api-python/.env.example apps/api-python/.env  (ajuste FLUXO_* se precisar)
  1) API:      cd apps/api-python && pip install -e ".[dev]"
               python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
  2) Web:      na raiz: pnpm install && pnpm dev:web   → http://localhost:3000
  3) Admin:    na raiz: pnpm dev:admin                → http://localhost:3001
  4) Worker:   cd apps/worker-python && python -m worker.main   (opcional)
  5) Saúde:    curl -s http://127.0.0.1:8000/health/db

  Ou tudo junto (API + web + admin):  ./scripts/fluxo-local-apps.sh

Documentação: docs/operations/fluxo-local-linux.md
EOF

if [[ "$WITH_API" -eq 1 ]]; then
  echo ""
  echo "A iniciar API (uvicorn) em segundo plano..."
  (
    cd "${REPO_ROOT}/apps/api-python"
    exec python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
  ) &
  echo "API em http://127.0.0.1:8000 (PID $!)"
fi
