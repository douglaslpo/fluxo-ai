# MinIO no Windows (sem Docker)

Objetivo: mesmo contrato que `infra/docker/docker-compose.yml` — **API S3 na porta 9000**, consola **9001**, utilizador/senha **`minioadmin` / `minioadmin`**.

## Instalação (winget)

Num PowerShell **como utilizador normal** (pode pedir elevação na primeira vez):

```powershell
winget install MinIO.Server --accept-package-agreements --accept-source-agreements
```

Se o comando `minio` não for reconhecido, **feche e reabra o terminal** (ou reinicie o Cursor/IDE).

Pacote: **`MinIO.Server`**. Cliente S3 opcional: **`MinIO.Client`** (`mc`).

## Arranque rápido (projeto)

Na raiz do repositório:

```powershell
.\scripts\start-minio-local.ps1
```

- Dados em `infra/local-minio/data/` (pasta ignorada pelo Git).
- Deixe esta janela aberta enquanto desenvolve.

**Consola Web:** [http://127.0.0.1:9001](http://127.0.0.1:9001) — login `minioadmin` / `minioadmin`. Crie um bucket (ex. `fluxo-documents`) se o teu pipeline precisar.

## API Python (Fluxo)

Em `apps/api-python/app/config.py` o default já é:

- `FLUXO_MINIO_ENDPOINT=localhost:9000`

Quando o código passar a usar access key/secret no cliente S3, usa os mesmos valores que o MinIO:

- **Access key:** `minioadmin`  
- **Secret key:** `minioadmin`  

(ou as variáveis `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` que definires ao arrancar o `minio server`.)

## Sem winget

Descarregar o binário oficial: [MinIO Downloads](https://min.io/download) → Windows → `minio.exe`, e:

```powershell
$env:MINIO_ROOT_USER = "minioadmin"
$env:MINIO_ROOT_PASSWORD = "minioadmin"
.\minio.exe server C:\caminho\para\dados --address ":9000" --console-address ":9001"
```

## Ver também

- [`fluxo-local-windows.md`](./fluxo-local-windows.md) — Postgres, Redis, API, web.
