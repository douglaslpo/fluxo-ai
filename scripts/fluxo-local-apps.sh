#!/usr/bin/env bash
# API + web-next + admin-web em paralelo (Postgres/Redis já a correr — ver fluxo-local-linux.md).
# Equivalente a scripts/fluxo-local-apps.ps1 (Linux/macOS).

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
API_DIR="${REPO_ROOT}/apps/api-python"
WORKER_DIR="${REPO_ROOT}/apps/worker-python"

APENAS_API=0
SEM_ADMIN=0
COM_WORKER=0
INSTALAR_DEPS_NODE=0
INSTALAR_DEPS_API=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --apenas-api) APENAS_API=1; shift ;;
    --sem-admin) SEM_ADMIN=1; shift ;;
    --com-worker) COM_WORKER=1; shift ;;
    --instalar-deps-node) INSTALAR_DEPS_NODE=1; shift ;;
    --instalar-deps-api) INSTALAR_DEPS_API=1; shift ;;
    -h|--help)
      grep '^#' "$0" | grep -v '^#!/' | sed 's/^# //' | head -25
      exit 0
      ;;
    *) echo "Argumento desconhecido: $1" >&2; exit 1 ;;
  esac
done

echo "=== Fluxo AI — apps locais (sem subir Docker aqui) ==="
echo "Repo: $REPO_ROOT"
echo "Pressupostos: Postgres (fluxoai), Redis, migrações OK | API http://127.0.0.1:8000"
echo ""

cleanup() {
  local p
  p=$(jobs -p 2>/dev/null || true)
  if [[ -n "$p" ]]; then
    kill $p 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [[ "$INSTALAR_DEPS_NODE" -eq 1 ]]; then
  (cd "$REPO_ROOT" && pnpm install)
fi

if [[ "$APENAS_API" -eq 0 ]] && [[ ! -d "${REPO_ROOT}/node_modules" ]]; then
  echo "node_modules em falta na raiz — a correr pnpm install..."
  (cd "$REPO_ROOT" && pnpm install)
fi

if [[ "$INSTALAR_DEPS_API" -eq 1 ]]; then
  (cd "$API_DIR" && pip install -e ".[dev]")
fi

(
  cd "$API_DIR"
  if [[ -f .venv/bin/activate ]]; then
    # shellcheck source=/dev/null
    source .venv/bin/activate
  fi
  exec python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
) &
echo "API :8000 (PID $!)"

if [[ "$APENAS_API" -eq 0 ]]; then
  (cd "$REPO_ROOT" && exec pnpm dev:web) &
  echo "web-next :3000 (PID $!)"
  if [[ "$SEM_ADMIN" -eq 0 ]]; then
    (cd "$REPO_ROOT" && exec pnpm dev:admin) &
    echo "admin-web :3001 (PID $!)"
  fi
fi

if [[ "$COM_WORKER" -eq 1 ]]; then
  (
    cd "$WORKER_DIR"
    if [[ -f ../api-python/.venv/bin/activate ]]; then
      # shellcheck source=/dev/null
      source ../api-python/.venv/bin/activate
    fi
    exec python -m worker.main
  ) &
  echo "worker-python (PID $!)"
fi

echo ""
echo "URLs: web http://localhost:3000 | API http://127.0.0.1:8000/health/db"
if [[ "$SEM_ADMIN" -eq 0 ]] && [[ "$APENAS_API" -eq 0 ]]; then
  echo "      admin http://localhost:3001"
fi
echo "Ctrl+C encerra os processos em segundo plano."
wait
