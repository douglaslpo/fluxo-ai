#!/usr/bin/env bash
# Sobe só o Postgres do Paperclip na porta 5433 (equivalente ao serviço paperclip-postgres do compose).
# Útil quando `docker compose --profile paperclip` não está disponível (Compose v1 ou só `docker run`).
#
# Uso: ./run-paperclip-postgres.sh
# Depois: DATABASE_URL=postgres://paperclip:paperclip@127.0.0.1:5433/paperclip (paperclip/.env)

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAME="${PAPERCLIP_CONTAINER_NAME:-paperclip-dev-postgres}"
PORT="${PAPERCLIP_PG_PORT:-5433}:5432"
IMAGE="${PAPERCLIP_PG_IMAGE:-postgres:17-alpine}"

if docker ps -a --format '{{.Names}}' | grep -qx "$NAME"; then
  echo "Container $NAME já existe — a iniciar..."
  docker start "$NAME"
else
  echo "A criar $NAME (imagem $IMAGE, host :${PORT%%:*})..."
  docker run -d \
    --name "$NAME" \
    -e POSTGRES_USER="${PAPERCLIP_PG_USER:-paperclip}" \
    -e POSTGRES_PASSWORD="${PAPERCLIP_PG_PASSWORD:-paperclip}" \
    -e POSTGRES_DB="${PAPERCLIP_PG_DB:-paperclip}" \
    -p "$PORT" \
    "$IMAGE"
fi

echo "Aguardar pg_isready..."
for i in $(seq 1 30); do
  if docker exec "$NAME" pg_isready -U paperclip -d paperclip >/dev/null 2>&1; then
    echo "Postgres Paperclip pronto em 127.0.0.1:${PORT%%:*}"
    exit 0
  fi
  sleep 1
done
echo "Timeout — verifique: docker logs $NAME" >&2
exit 1
