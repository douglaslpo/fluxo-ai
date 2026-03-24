# Migrações PostgreSQL (Fluxo AI)

## Ordem e ficheiros

| Ordem | Ficheiro | Conteúdo (resumo) |
|------:|----------|-------------------|
| 001 | `init/001_init.sql` | Core: tenants, users, cash, documents, agent_tasks, … |
| 002 | `init/002_agent_run_idempotency.sql` | Idempotência callbacks Paperclip |
| 003 | `init/003_receivables_payables.sql` | AR / AP |
| 004 | `init/004_cash_forecasts.sql` | Cenários de projeção |
| 005 | `init/005_domain_outbox.sql` | Fila de eventos de domínio |
| 006 | `init/006_bank_reconciliation_lines.sql` | Conciliação bancária MVP |
| 007 | `init/007_pg_trgm_webhook_failures.sql` | `pg_trgm` + falhas de webhook |
| 008 | `init/008_registration_and_passwords.sql` | `users.password_hash`, `is_active`, `registration_requests` (aprovação admin) |
| 009 | `init/009_demo_admin_user.sql` | Utilizador `admin@demo.com` + senha dev (`FluxoDemo!2025`) se ainda não existir |

## Seed sintético (dados de demo)

| Ficheiro | Uso |
|----------|-----|
| `seed-synthetic-demo.sql` | Tenant `synthetic-marazul`, caixa, AR/AP, documentos/chunks, conciliação, forecasts, tickets, agentes. |
| `apply-seed-synthetic-demo.ps1` | Aplica o SQL (`-UseDockerExec` ou `DATABASE_URL`). |

Documentação: `docs/data/synthetic-seed-overview.md`.

## Docker: primeiro `up` com volume novo

O `docker-compose.yml` monta `postgres/init` em `/docker-entrypoint-initdb.d`. O Postgres executa **todos** os `.sql` por ordem **alfabética** na **primeira** inicialização do volume.

- **Volume já existente:** o `init` **não** corre outra vez → use `apply-all-migrations.ps1` / `apply-all-migrations.sh` (ou scripts `apply-00x-*.ps1` individuais).

## Postgres instalado no Windows (sem Docker)

Credenciais alinhadas ao projeto:

| Uso | Utilizador | Senha | Base |
|-----|------------|-------|------|
| **API, worker, migrações** | `fluxoai` | `fluxoai` | `fluxoai` |
| **Superuser (só admin BD)** | `postgres` | `postgres` | `postgres` |

1. Uma vez: na pasta `infra/docker/postgres` execute **`.\setup-local-postgres.ps1`** (cria role + BD `fluxoai` com o user `postgres`).
2. Migrações como `fluxoai`:

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
.\apply-all-migrations.ps1
```

Ficheiros: `setup-local-fluxoai-db.sql` (só role), `setup-local-postgres.ps1` (role + `CREATE DATABASE` se faltar).

## Script único (recomendado para dev / BD já criado)

Na pasta `infra/docker/postgres`:

```powershell
.\apply-all-migrations.ps1 -UseDockerExec
```

Ou com `psql` local:

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
cd infra\docker\postgres   # a partir da raiz do repo (nao repita cd se ja estiver nesta pasta)
.\apply-all-migrations.ps1
```

Se aparecer **psql nao encontrado**: o script procura `psql.exe` em `C:\Program Files\PostgreSQL\<versao>\bin\` automaticamente. Pode forçar: `$env:FLUXO_PSQL_EXE = "C:\Program Files\PostgreSQL\17\bin\psql.exe"`.

### Erro: permissão negada ao criar extensão `pgcrypto` (ou `pg_trgm`)

As extensões são instaladas pelo **superuser** na base `fluxoai`. Volte a correr **`setup-local-postgres.ps1`** (ele aplica `setup-local-postgres-extensions.sql`), ou manualmente:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://postgres:SENHA@127.0.0.1:5432/fluxoai" -f infra\docker\postgres\setup-local-postgres-extensions.sql
```

Depois: `apply-all-migrations.ps1` como `fluxoai`.

### Erro: permissão negada para esquema `public`

Em **PostgreSQL 15+** o `public` é mais restrito. Volte a correr **`setup-local-postgres.ps1`** (faz `ALTER DATABASE ... OWNER TO fluxoai` e `GRANT USAGE, CREATE ON SCHEMA public TO fluxoai`), ou execute como superuser na BD `fluxoai` o ficheiro `setup-local-postgres-extensions.sql` atualizado.

## Ao adicionar migracao 008+

1. Crie `init/008_nome_descritivo.sql` (use `IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` quando possível).
2. Acrescente **`008_nome_descritivo.sql`** ao array `$MigrationFiles` em **`apply-all-migrations.ps1`** (no topo do script).
3. Atualize esta tabela em **MIGRATIONS.md**.
4. (Opcional) Crie `apply-008-....ps1` espelhando os scripts `apply-002-` … `apply-007-` para quem preferir aplicar só essa migração.

## Reset total do BD (apaga dados)

```powershell
docker compose -f infra/docker/docker-compose.yml down
docker volume rm apresentar_postgres_data   # o nome pode variar: docker volume ls | findstr postgres
docker compose -f infra/docker/docker-compose.yml up -d
```

Depois confirme com `apply-all-migrations.ps1 -UseDockerExec` se o volume já tinha sido criado antes sem todos os scripts.

> Em Windows o nome do volume costuma ser `<pasta_projeto>_postgres_data` ou prefixo do compose.
