#!/usr/bin/env bash
# Ajuda a preparar dependências no Linux (Ubuntu/Debian): cliente psql, Redis, MinIO binário.
# Executar apenas se ainda não tiver Redis/MinIO — ou use só Docker (recomendado: fluxo-local-iniciar.sh).
#
# Uso: ./scripts/install-linux-prereqs.sh
# Requer: curl, sudo (para apt install).

set -euo pipefail

echo "=== Fluxo AI — pré-requisitos Linux (opcional) ==="
echo ""

if command -v apt-get >/dev/null 2>&1; then
  echo "A instalar postgresql-client e redis-server (apt)..."
  sudo apt-get update -qq
  sudo apt-get install -y postgresql-client redis-server
else
  echo "apt-get não encontrado — instale manualmente: postgresql-client, redis."
fi

ARCH=$(uname -m)
case "$ARCH" in
  x86_64) MINIO_ARCH=amd64 ;;
  aarch64|arm64) MINIO_ARCH=arm64 ;;
  *)
    echo "Arquitetura $ARCH: baixe MinIO manualmente em https://min.io/download" >&2
    MINIO_ARCH=""
    ;;
esac

LOCAL_BIN="${HOME}/.local/bin"
mkdir -p "$LOCAL_BIN"

if [[ -n "$MINIO_ARCH" ]] && [[ ! -x "${LOCAL_BIN}/minio" ]]; then
  echo "A descarregar MinIO para ${LOCAL_BIN}/minio ..."
  curl -fsSL -o "${LOCAL_BIN}/minio" "https://dl.min.io/server/minio/release/linux-${MINIO_ARCH}/minio"
  chmod +x "${LOCAL_BIN}/minio"
  echo "Adicione ao PATH: export PATH=\"${LOCAL_BIN}:\$PATH\""
else
  if [[ -x "${LOCAL_BIN}/minio" ]]; then
    echo "MinIO já existe em ${LOCAL_BIN}/minio"
  fi
fi

if command -v systemctl >/dev/null 2>&1; then
  sudo systemctl enable --now redis-server 2>/dev/null || true
fi

echo ""
echo "Concluído. Stack completa sem Postgres nativo:"
echo "  ./scripts/fluxo-local-iniciar.sh"
echo ""
echo "Ou PostgreSQL nativo + só Redis/MinIO em Docker:"
echo "  ./infra/docker/postgres/setup-local-postgres.sh"
echo "  export DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
echo "  ./scripts/fluxo-local-iniciar.sh --redis-minio-only --migrations-only"
