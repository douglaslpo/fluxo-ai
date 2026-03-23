# Iniciar Paperclip no Windows (com Fluxo AI)

## Configuração de base de dados

- **Predefinição atual no repo:** Postgres em **`127.0.0.1:5432`**, base **`paperclip`**, utilizador/senha **`paperclip`/`paperclip`** — ajuste em `paperclip/.env` e `paperclip/.paperclip/config.json` se o teu servidor for diferente.
- **Stack Docker “dois Postgres”:** o container dedicado ao Paperclip expõe **5433** no host para não conflitar com o Fluxo na 5432 — nesse caso usa `DATABASE_URL=...@127.0.0.1:5433/paperclip`. Ver `docs/operations/fluxo-paperclip-full-stack.md`.

## Por que o `pnpm dev` pode falhar?

1. **Postgres inacessível** — Base `paperclip` tem de existir e o utilizador tem de conseguir ligar.
2. **Postgres embutido no Windows** — O ficheiro `paperclip/.paperclip/config.json` (ignorado pelo Git) com `mode: postgres` evita o modo embedded que costuma falhar. Exemplo: `paperclip/doc/examples/paperclip-config.postgres-fluxo.json`.
3. **Variáveis** — `paperclip/.env`: `DATABASE_URL`, `PORT`, `SERVE_UI`, `BETTER_AUTH_SECRET`.

## Passo a passo

### 1) Garantir Postgres (5432)

- Se usas o Postgres do Fluxo no Docker (`fluxoai-postgres` na 5432), cria a base e o utilizador, por exemplo:

```sql
CREATE USER paperclip WITH PASSWORD 'paperclip';
CREATE DATABASE paperclip OWNER paperclip;
```

(Adapta se já tiveres outro utilizador com permissões na mesma instância.)

### 2) Migrações

```powershell
cd paperclip
pnpm db:migrate
```

### 3) Iniciar API + UI

```powershell
pnpm dev
```

- UI/API: em geral `http://127.0.0.1:3100` (conforme `PORT` no `.env`).
- Para o Fluxo: `FLUXO_PAPERCLIP_API_BASE_URL=http://127.0.0.1:3100/api` (ou a porta que definires).

### Opcional: Postgres só Paperclip na 5433 (Docker)

```powershell
cd infra\docker
docker compose --profile paperclip up -d paperclip-postgres
```

Depois altera `DATABASE_URL` e `config.json` para **5433**.

### Stack completa (script)

`scripts\Fluxo-Full-Stack.cmd` ou `.\scripts\fluxo-local-full-stack.ps1` — ver `docs/operations/fluxo-paperclip-full-stack.md`.

## Erros comuns

| Erro | Ação |
|------|------|
| `ECONNREFUSED 127.0.0.1:5432` | Postgres a correr; porta/host corretos em `.env`. |
| `password authentication failed` | Ajusta utilizador/senha no `DATABASE_URL`. |
| `embedded PostgreSQL ... init script exited` | Garante `paperclip/.paperclip/config.json` com `mode: postgres`. |
| Auth / cookies | `BETTER_AUTH_SECRET` longo em `paperclip/.env`. |
| `spawn codex ENOENT` ao abrir custos/quotas | Normal se **Codex CLI** não estiver instalado no PATH. O servidor não deve cair (correção em `adapter-codex-local`); instala `codex` só se quiseres quotas OpenAI na UI. |
