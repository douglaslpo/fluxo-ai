#!/usr/bin/env bash
# MinIO local (S3) — API :9000, consola :9001 (igual ao docker-compose).
# Requer o binário minio no PATH ou defina MINIO_EXE.
#
# Instalação rápida (Linux x86_64):
#   mkdir -p ~/.local/bin && curl -fsSL -o ~/.local/bin/minio https://dl.min.io/server/minio/release/linux-amd64/minio && chmod +x ~/.local/bin/minio
#   export PATH="$HOME/.local/bin:$PATH"

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-${REPO_ROOT}/infra/local-minio/data}"
MINIO_EXE="${MINIO_EXE:-minio}"

mkdir -p "$DATA_DIR"
DATA_DIR="$(cd "$DATA_DIR" && pwd)"

export MINIO_ROOT_USER="${MINIO_ROOT_USER:-minioadmin}"
export MINIO_ROOT_PASSWORD="${MINIO_ROOT_PASSWORD:-minioadmin}"

if ! command -v "$MINIO_EXE" >/dev/null 2>&1; then
  echo "MinIO não encontrado no PATH." >&2
  echo "Opções: instale o pacote da distro, use Docker (infra/docker/docker-compose.yml serviço minio)," >&2
  echo "ou baixe: https://min.io/docs/minio/linux/operations/installation.html" >&2
  exit 1
fi

echo "MinIO — dados: $DATA_DIR"
echo "API S3: http://127.0.0.1:9000 | Consola: http://127.0.0.1:9001"
echo "Utilizador: $MINIO_ROOT_USER | Senha: $MINIO_ROOT_PASSWORD"
echo ""

exec "$MINIO_EXE" server "$DATA_DIR" --console-address ":9001"
