# Fluxo AI — ambiente local no Linux

Este guia cobre **PostgreSQL**, **Redis**, **MinIO** e as **apps** (API, web, worker) no mesmo modelo do Windows (`docs/operations/fluxo-local-windows.md`), com scripts em Bash.

## Pré-requisitos

- **Docker** (recomendado para Redis + MinIO + Postgres em containers) ou serviços nativos.
- **Node.js + pnpm** (frontend).
- **Python 3.11+** (API e worker).
- **Git**.

Opcional: cliente **`psql`** (`postgresql-client`) para migrações sem `docker exec`.

---

## Caminho rápido: tudo em Docker (Postgres + Redis + MinIO)

Na raiz do repositório:

```bash
./scripts/fluxo-local-iniciar.sh
```

Isto executa `docker compose` em `infra/docker/docker-compose.yml`, espera o Postgres e aplica as migrações **001–009** via `infra/docker/postgres/apply-all-migrations.sh`.

- API opcional no mesmo comando: `./scripts/fluxo-local-iniciar.sh --with-api`
- Só migrações (container `fluxoai-postgres` já a correr): `./scripts/fluxo-local-iniciar.sh --migrations-only` (ou com `export DATABASE_URL=...` para Postgres nativo). Não use `--redis-minio-only` junto com `--migrations-only` — é redundante; o script trata `--migrations-only` primeiro.

Variáveis de porta e credenciais: copie a raiz `.env.example` para `.env` na mesma pasta e ajuste; o Compose lê `POSTGRES_*`, `REDIS_PORT`, `MINIO_*`.

---

## PostgreSQL nativo + Redis e MinIO em Docker

Útil quando já tens o servidor PostgreSQL local (pacote da distro ou instalado à parte).

1. **Uma vez** — criar role `fluxoai`, base `fluxoai` e extensões:

   ```bash
   cd infra/docker/postgres
   # Ajuste PGSUPERURL se o teu superuser não for postgres/postgres
   ./setup-local-postgres.sh
   ```

2. **Migrações:**

   ```bash
   export DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai
   ./apply-all-migrations.sh
   ```

3. **Só Redis e MinIO** no Docker (sem container de Postgres):

   ```bash
   cd ../../../   # raiz do repo
   ./scripts/fluxo-local-iniciar.sh --redis-minio-only --skip-migrations
   ```

4. Copiar `apps/api-python/.env.example` → `apps/api-python/.env` (DSN, Redis, MinIO alinhados a `127.0.0.1`).

---

## Sem Docker: Redis e MinIO instalados na máquina

- **Redis:** por exemplo `sudo apt install redis-server` e `sudo systemctl enable --now redis-server`.
- **MinIO:** binário oficial ou script de ajuda:

  ```bash
  ./scripts/install-linux-prereqs.sh   # Ubuntu/Debian: psql client, redis; descarrega MinIO em ~/.local/bin
  export PATH="$HOME/.local/bin:$PATH"
  ./scripts/start-minio-local.sh
  ```

Credenciais padrão do projeto: `minioadmin` / `minioadmin`; API S3 em `127.0.0.1:9000`, consola em `9001`.

---

## Apps (web + API + admin)

Com BD e Redis prontos:

```bash
pnpm install
./scripts/fluxo-local-apps.sh
```

Opções: `--apenas-api`, `--sem-admin`, `--com-worker`, `--instalar-deps-api`, `--instalar-deps-node`.

Equivalente manual: `README.md` na secção “Como iniciar”.

---

## Paperclip — Postgres (5432 ou 5433)

**Recomendado (um só Postgres com o Fluxo):** na **5432** (container `fluxoai-postgres`), cria o utilizador e a base `paperclip` e usa `DATABASE_URL=...@127.0.0.1:5432/paperclip` em `paperclip/.env`:

```bash
cd infra/docker/postgres
./setup-paperclip-db-on-fluxo-postgres.sh
```

**Postgres dedicado só Paperclip (5433):** se preferires o serviço `paperclip-postgres` do compose:

```bash
cd infra/docker
docker compose --profile paperclip up -d paperclip-postgres
```

**Sem plugin Compose** na 5433: `./infra/docker/run-paperclip-postgres.sh`

Depois: `cd paperclip && pnpm db:migrate` e `pnpm dev`. Ver [fluxo-paperclip-full-stack.md](./fluxo-paperclip-full-stack.md).

**Agente CEO/Criador com Cursor CLI:** se o onboarding usou `gemini_local` e o `npx` cai no Node do sistema (v18), o Gemini CLI pode falhar com `Invalid regular expression flags`. Para o fluxo com **Cursor CLI** (`agent`), na raiz do repo: `node scripts/paperclip-switch-agent-to-cursor.mjs "Criador"` (ou o nome do agente) e depois `agent login` no mesmo utilizador que corre o Paperclip.

---

## Resolução de problemas

| Sintoma | Ação |
|--------|------|
| `docker: permission denied` | Adicionar o utilizador ao grupo `docker` e voltar a iniciar sessão, ou usar `sudo` só para o daemon conforme a tua política. |
| `ECONNREFUSED` `127.0.0.1:5433` (migrate Paperclip) | Subir o Postgres Paperclip (secção **Paperclip — Postgres na porta 5433** acima). |
| Migrações em volume Docker antigo | O `init` do Postgres só corre na **primeira** criação do volume; use `./scripts/fluxo-local-iniciar.sh --migrations-only` ou `apply-all-migrations.sh`. |
| `GET /health/db` sem `agent_run_idempotency_table` | Migrações incompletas; voltar a correr `apply-all-migrations.sh`. |

Documentação relacionada: [fluxo-local-apps.md](./fluxo-local-apps.md), [minio-windows.md](./minio-windows.md) (paridade de portas com Linux).
