# Rodar todas as aplicações localmente (BD já no Postgres/Redis)

Quando **Postgres** (base `fluxoai`, migracoes aplicadas) e **Redis** já estão a correr na máquina **sem Docker**, use este fluxo para subir **API + frontends** (e opcionalmente **worker** e **MinIO**).

## Arranque rápido (Windows)

Na **raiz do repositório**:

> Se aparecer **`'next' não é reconhecido`** ou **`node_modules missing`**: na raiz execute **`pnpm install`** (obrigatório antes de `pnpm dev:web` / `dev:admin`). O script `fluxo-local-apps.ps1` tenta fazer isto automaticamente se `node_modules` não existir.

```powershell
# primeira vez (Node) — obrigatório para Next.js
pnpm install

# primeira vez (API) — recomendado venv
cd apps\api-python
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cd ..\..

# opcional: worker (mesmo Python ou outro venv)
cd apps\worker-python
pip install "psycopg[binary]>=3.2.9" "redis>=5.0.0"
cd ..\..
```

Abrir **todas** as apps em janelas separadas:

```powershell
.\scripts\fluxo-local-apps.ps1
```

Ou **duplo clique** em `scripts\Fluxo-Local-Apps.cmd`.

| Destino | URL / porta |
|---------|-------------|
| Web cliente (`web-next`) | http://localhost:3000 |
| Admin (`admin-web`) | http://localhost:3001 (ou `pnpm dev:admin:3010` → :3010) |
| API FastAPI | http://127.0.0.1:8000 |
| Health DB | http://127.0.0.1:8000/health/db |

### Opções do script

| Parâmetro | Efeito |
|-----------|--------|
| `-ComWorker` | Janela extra com `worker-python` (outbox, ingestão). |
| `-ComMinio` | Janela extra com MinIO (`scripts/start-minio-local.ps1`). |
| `-ApenasApi` | Só API. |
| `-SemAdmin` | Não abre admin-web. |
| `-InstalarDepsNode` | Corre `pnpm install` na raiz antes. |
| `-InstalarDepsApi` | Corre `pip install -e ".[dev]"` na API antes. |

Exemplo:

```powershell
.\scripts\fluxo-local-apps.ps1 -ComWorker -ComMinio
```

## Variáveis de ambiente (API)

Copie `apps/api-python/.env.example` → `apps/api-python/.env` e confirme:

- `FLUXO_POSTGRES_DSN` → Postgres local (`fluxoai`)
- `FLUXO_REDIS_URL` → Redis local (`redis://127.0.0.1:6379/0`)
- `FLUXO_MINIO_ENDPOINT` → se usar upload de documentos (`127.0.0.1:9000`)

O **web-next** usa por defeito `http://localhost:8000` na sessão (ajustável na UI / `sessionStorage`).

### Integração entre apps (faixa «Stack local» e cabeçalho do Admin)

No **web-next** (dev), a faixa **Stack local** no topo e os links em `/entrada` usam variáveis `NEXT_PUBLIC_*` para abrir Admin, Paperclip UI, health da API e OpenAPI. No **admin-web**, o cabeçalho expõe os mesmos atalhos (Web, Paperclip, API).

Copie os exemplos de `apps/web-next/.env.example` e `apps/admin-web/.env.example` para `.env.local` e ajuste portas se necessário:

| Variável | Uso típico |
|----------|------------|
| `NEXT_PUBLIC_FLUXO_ADMIN_URL` | Admin global (ex. `http://localhost:3001` ou `:3010`) |
| `NEXT_PUBLIC_FLUXO_WEB_URL` | Web cliente (SSR; no browser usa o `origin` atual) |
| `NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL` | UI do board Paperclip (ex. `:3100` ou Vite `:5173`) |
| `NEXT_PUBLIC_FLUXO_API_BASE_URL` | Base da API Fluxo (ex. `http://localhost:8000`) |

## Paperclip (opcional)

Orquestração de agentes: servidor Paperclip à parte (ex. `paperclip/` + script Windows no README da raiz). O web usa por defeito `http://127.0.0.1:3101/api`.

## Ordem manual (sem script)

1. `cd apps\api-python` → ativar venv → `python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`
2. Na raiz: `pnpm dev:web`
3. Na raiz: `pnpm dev:admin`
4. (Opcional) `cd apps\worker-python` → `python -m worker.main`

## Ver também

- [fluxo-local-windows.md](./fluxo-local-windows.md) — Postgres, migrações, MinIO nativo
- [minio-windows.md](./minio-windows.md)
- [MIGRATIONS.md](../../infra/docker/postgres/MIGRATIONS.md)
