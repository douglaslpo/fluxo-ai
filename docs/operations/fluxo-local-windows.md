# Fluxo AI — ambiente local no Windows (passo a passo)

Este guia alinha **infra Docker**, **base de dados completa** e **apps** (API, web, worker opcional).

> **Já tens Postgres + Redis locais e só queres subir as apps?** Vai direto a **[fluxo-local-apps.md](./fluxo-local-apps.md)** (`scripts\fluxo-local-apps.ps1` ou `Fluxo-Local-Apps.cmd`).

## Postgres nativo (`fluxoai` + `postgres`)

Credenciais usadas neste repositório em desenvolvimento local:

| Função | User | Password | Database |
|--------|------|----------|----------|
| **Aplicação e migrações** | `fluxoai` | `fluxoai` | `fluxoai` |
| **Superuser (criar BD / extensões)** | `postgres` | `postgres` | `postgres` |

**Primeira configuração (uma vez):**

```powershell
cd infra\docker\postgres
.\setup-local-postgres.ps1
```

O script também instala **`pgcrypto`** e **`pg_trgm`** na base `fluxoai` como **superuser**, faz **`ALTER DATABASE fluxoai OWNER TO fluxoai`** e **`GRANT ... ON SCHEMA public`** (PostgreSQL 15+ exige isto para o `fluxoai` poder criar tabelas).

Depois:

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
.\apply-all-migrations.ps1
```

Em `apps/api-python`, copie `.env.example` → `.env` (já vem com `FLUXO_POSTGRES_DSN` para `fluxoai`). Não uses o utilizador `postgres` na API.

## MinIO sem Docker

Se já tens Postgres e Redis nativos, instala e arranca MinIO: **[minio-windows.md](./minio-windows.md)** (`winget install MinIO.Server` + `scripts/start-minio-local.ps1`).

## Pré-requisitos

1. **Docker Desktop** instalado e a correr (Linux containers).
2. **Git** (clone do repositório).
3. **Node.js + pnpm** (para `web-next` / monorepo).
4. **Python 3.11+** (API e worker).
5. (Opcional) **PostgreSQL client** (`psql`) se quiser aplicar migrações sem `docker exec`.

---

## Caminho rápido: executável / script

### Stack Fluxo + Paperclip (infra + apps + janela Paperclip)

Para desenvolver **integração E2E** (task, dispatch, plugins) com os dois sistemas:

- **`scripts\Fluxo-Full-Stack.cmd`** ou **`.\scripts\fluxo-local-full-stack.ps1`**
- Guia: **[fluxo-paperclip-full-stack.md](./fluxo-paperclip-full-stack.md)** (Postgres Paperclip na porta **5433** com `docker compose --profile paperclip`).

### A) Duplo clique ou CMD

1. Abra o Explorador de ficheiros na pasta do projeto.
2. Entre em **`scripts`**.
3. Faça **duplo clique** em **`Fluxo-Local-Iniciar.cmd`**.

Isto vai:

- Executar `docker compose` em `infra/docker` (Postgres, Redis, MinIO).
- Esperar o Postgres ficar pronto.
- Correr **`apply-all-migrations.ps1`** (todas as migrações **001–007**).

**Com API numa janela nova:**

```cmd
cd scripts
Fluxo-Local-Iniciar.cmd -ComApi
```

> A janela da API assume que `python` está no PATH e que já instalou dependências em `apps/api-python` (`pip install -e ".[dev]"`). Se falhar, siga a secção manual da API abaixo.

### B) PowerShell direto

Na **raiz do repositório**:

```powershell
.\scripts\fluxo-local-iniciar.ps1
```

Opções úteis:

| Parâmetro | Efeito |
|-----------|--------|
| `-ComApi` | Abre nova janela com `uvicorn` na porta 8000. |
| `-PularMigracoes` | Só sobe Docker, não aplica SQL. |
| `-SomenteMigracoes` | Não faz `compose up`; só aplica migrações (Postgres já a correr). |

---

## Manual — passo a passo completo

### 1) Subir infraestrutura (Docker)

PowerShell na **raiz do repo**:

```powershell
docker compose -f infra/docker/docker-compose.yml up -d
```

Verifique:

```powershell
docker ps
```

Deve aparecer `fluxoai-postgres`, `fluxoai-redis`, `fluxoai-minio`.

### 2) Criar / atualizar o banco (todas as migrações)

**Opção A — recomendada (container):**

```powershell
cd infra\docker\postgres
.\apply-all-migrations.ps1 -UseDockerExec
```

**Opção B — `psql` no host (Postgres local, user `fluxoai`):**

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
cd infra\docker\postgres
.\apply-all-migrations.ps1
```

Se ainda não criou a base: `.\setup-local-postgres.ps1` na mesma pasta (liga como `postgres`/`postgres`).

> **Volume novo:** na primeira vez que o Postgres cria o volume, os ficheiros em `init/` também são executados automaticamente. Em volumes **já existentes**, use sempre `apply-all-migrations.ps1` após puxar novas migrações do Git.

**Quando o projeto ganhar migração 008+:** edite o array em `apply-all-migrations.ps1` e `MIGRATIONS.md` — ver `infra/docker/postgres/MIGRATIONS.md`.

### 3) API Python (FastAPI)

```powershell
cd apps\api-python
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Teste no browser ou curl:

- `http://127.0.0.1:8000/health`
- `http://127.0.0.1:8000/health/db` → deve indicar tabelas esperadas (ex.: `agent_run_idempotency`).

Variáveis opcionais: copie `apps/api-python/.env.example` para `.env` se existir; por defeito a DSN aponta para `localhost:5432` com user `fluxoai`.

### 4) Frontend (`web-next`)

Na **raiz do monorepo** (onde está o `package.json` principal):

```powershell
pnpm install
pnpm dev:web
```

Abra `http://localhost:3000`.

### 5) Worker (opcional — outbox, Redis, ingestão)

```powershell
cd apps\worker-python
pip install "psycopg[binary]>=3.2.9" "redis>=5.0.0"
python -m worker.main
```

Detalhes de env: `apps/worker-python/.env.example` e `docs/architecture/domain-outbox.md`.

### 6) Paperclip (opcional)

Ver `README.md` na raiz — script Windows em `paperclip/scripts/...` com Postgres dedicado ou externo.

---

## Problemas frequentes

| Sintoma | O que fazer |
|---------|-------------|
| `docker compose` falha | Docker Desktop ligado; porta 5432 livre ou altere `POSTGRES_PORT` no `.env` do compose. |
| Migração 007 falha em `CREATE EXTENSION` | Imagem oficial Postgres costuma permitir; em RDS restrito, peça ao DBA `pg_trgm`. |
| API 503 em conciliação | Migrações **006** e **007** aplicadas? |
| Volume antigo sem tabelas novas | Correr `apply-all-migrations.ps1 -UseDockerExec` (não apaga dados se SQL for idempotente). |
| Reset **total** (apagar dados) | `docker compose -f infra/docker/docker-compose.yml down`, remover volume `*_postgres_data`, `up -d` de novo + migrações. |

---

## Ficheiros de referência

| Ficheiro | Função |
|----------|--------|
| `scripts/Fluxo-Local-Iniciar.cmd` | Atalho duplo clique |
| `scripts/fluxo-local-iniciar.ps1` | Orquestra Docker + migrações |
| `infra/docker/postgres/apply-all-migrations.ps1` | Aplica **001–007** em ordem |
| `infra/docker/postgres/MIGRATIONS.md` | Lista de migrações e como evoluir |
| `README.md` (raiz) | Visão geral do projeto |
