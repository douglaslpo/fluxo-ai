# Stack local: Fluxo AI + Paperclip (um comando, serviços ligados)

Objetivo: **subir infraestrutura e aplicações em paralelo** para desenvolvimento e testes E2E (task → dispatch → run → callback), sem conflito de porta entre os dois Postgres.

## O que o script faz

**`scripts/fluxo-local-full-stack.ps1`** (atalho: **`scripts/Fluxo-Full-Stack.cmd`**):

1. **`docker compose`** em `infra/docker`:
   - Sempre: Postgres Fluxo (`fluxoai-postgres`, host **5432**), Redis, MinIO.
   - Com profile **`paperclip`**: Postgres dedicado ao Paperclip (`paperclip-dev-postgres`, host **5433**).
2. **Migrações Fluxo** via `infra/docker/postgres/apply-all-migrations.ps1` (container `fluxoai-postgres`).
3. **Nova janela**: `paperclip/` → `pnpm dev` (servidor + UI do monorepo Paperclip).
4. **`scripts/fluxo-local-apps.ps1`**: API :8000, web-next :3000, admin :3001 (e opcionalmente worker / MinIO).

### Parâmetros úteis (PowerShell)

| Parâmetro | Efeito |
|-----------|--------|
| `-PularInfra` | Não executa Docker (BD já a correr). |
| `-SemPaperclipPostgres` | Só sobe stack Fluxo (sem container `paperclip-dev-postgres`). |
| `-SemPaperclip` | Não abre janela `pnpm dev` do Paperclip. |
| `-ComWorker` | Inclui worker Python (outbox / ingestão). |
| `-ComMinio` | Dispara script MinIO local se existir. |

```powershell
.\scripts\fluxo-local-full-stack.ps1
.\scripts\fluxo-local-full-stack.ps1 -ComWorker
.\scripts\fluxo-local-full-stack.ps1 -PularInfra -SemPaperclipPostgres
```

## Conectar Fluxo ↔ Paperclip

### 1) Paperclip — `paperclip/.env`

**Mesmo Postgres que o Fluxo (porta 5432):** cria o role e a base `paperclip` no servidor onde já corre `fluxoai` (ver `infra/docker/postgres/setup-paperclip-db-on-fluxo-postgres.sh`), depois:

```env
DATABASE_URL=postgres://paperclip:paperclip@127.0.0.1:5432/paperclip
PORT=3100
SERVE_UI=true
BETTER_AUTH_SECRET=<gere um segredo longo aleatório>
```

**Postgres dedicado** (profile `paperclip`, porta **5433** no host):

```env
DATABASE_URL=postgres://paperclip:paperclip@127.0.0.1:5433/paperclip
```

Execute migrações do Paperclip quando o projeto exigir (`pnpm --filter @paperclipai/db migrate` na pasta `paperclip/` — ver README do Paperclip).

### 2) API Fluxo — `apps/api-python/.env`

Alinhar com a URL real do Paperclip (path `/api` conforme deploy):

```env
FLUXO_PAPERCLIP_API_BASE_URL=http://127.0.0.1:3100/api
FLUXO_PAPERCLIP_AGENT_ID=<uuid do agente criado no Paperclip>
FLUXO_PAPERCLIP_AGENT_JWT=<token de agente / onboard>
FLUXO_PAPERCLIP_CALLBACK_API_KEY=<segredo para callbacks plugin bridge>
```

Ver também: `services/paperclip-integration/README.md`, `docs/integrations/paperclip-fluxo-callback.md`.

### 3) Plugins no Paperclip

- **Callback:** `plugin-fluxo-ai-bridge` (`report-run-to-fluxo`).
- **Leitura tesouraria:** `plugin-fluxo-treasury-read` (JWT Fluxo na instância).
- **Conciliação:** `plugin-fluxo-reconciliation`.

### 4) Ordem de verificação (saúde)

1. `GET http://127.0.0.1:8000/health/db` (Fluxo).
2. UI/API Paperclip no host/porta do `.env`.
3. Admin Fluxo → secção **Paperclip** (task + dispatch).
4. Web cliente → `/agentes` ou telas **Caixa + IA**.

## Docker Compose — profile `paperclip`

Definido em `infra/docker/docker-compose.yml` no serviço `paperclip-postgres` (`profiles: ["paperclip"]`).

Para subir só a infra sem o script:

```powershell
cd infra\docker
docker compose --profile paperclip up -d
```

## Documentação relacionada

- `docs/operations/fluxo-local-windows.md` — Postgres Fluxo nativo vs Docker.
- `docs/architecture/agent-knowledge-platform-evolution.md` — conhecimento por tenant, admin, evolução de agentes (produto + limites técnicos).
- `.agents/skills/fluxo-paperclip-stack/SKILL.md` — orientação para agentes de IA no repositório.
