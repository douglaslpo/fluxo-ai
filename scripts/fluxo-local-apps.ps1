<#
.SYNOPSIS
  Abre janelas separadas para correr API, web-next e admin-web (ambiente local, BD ja no Postgres/Redis locais).

.DESCRIPTION
  Nao sobe Docker. Pressupoe:
  - Postgres com migracoes aplicadas (fluxoai) e Redis a escuta
  - Opcional: MinIO :9000 para upload de documentos (ver scripts/start-minio-local.ps1)

.PARAMETER ApenasApi
  So inicia a API Python (porta 8000).

.PARAMETER SemAdmin
  Nao abre o admin-web (porta 3001).

.PARAMETER ComWorker
  Abre janela extra com worker-python (outbox / ingestao).

.PARAMETER ComMinio
  Abre janela extra com MinIO local (scripts/start-minio-local.ps1).

.PARAMETER InstalarDepsNode
  Corre `pnpm install` na raiz antes de abrir as apps (bloqueante).

.PARAMETER InstalarDepsApi
  Corre `pip install -e ".[dev]"` em apps/api-python (bloqueante, usa venv .venv se existir).

.EXAMPLE
  .\scripts\fluxo-local-apps.ps1

.EXAMPLE
  .\scripts\fluxo-local-apps.ps1 -ComWorker -ComMinio
#>
param(
  [switch]$ApenasApi,
  [switch]$SemAdmin,
  [switch]$ComWorker,
  [switch]$ComMinio,
  [switch]$InstalarDepsNode,
  [switch]$InstalarDepsApi
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ApiDir = Join-Path $RepoRoot "apps\api-python"
$WorkerDir = Join-Path $RepoRoot "apps\worker-python"
$MinioScript = Join-Path $RepoRoot "scripts\start-minio-local.ps1"

function Start-FluxoWindow {
  param(
    [string]$Title,
    [string]$WorkingDirectory,
    [string]$Command
  )
  $full = "Write-Host '$Title' -ForegroundColor Green; Set-Location -LiteralPath '$WorkingDirectory'; $Command"
  Start-Process powershell -WorkingDirectory $WorkingDirectory -ArgumentList @(
    "-NoExit", "-NoProfile", "-Command", $full
  )
}

Write-Host "=== Fluxo AI - apps locais (sem Docker) ===" -ForegroundColor Green
Write-Host "Repo: $RepoRoot"
Write-Host "Pressupostos: Postgres (fluxoai), Redis, migracoes OK | API http://127.0.0.1:8000" -ForegroundColor Yellow
Write-Host ""

# Sem node_modules na raiz o Next falha com 'next nao reconhecido' no Windows
if (-not $ApenasApi) {
  $rootNm = Join-Path $RepoRoot "node_modules"
  if (-not (Test-Path $rootNm)) {
    Write-Host "node_modules em falta na raiz - a correr pnpm install..." -ForegroundColor Yellow
    Push-Location $RepoRoot
    try {
      pnpm install
    }
    finally {
      Pop-Location
    }
  }
}

if ($InstalarDepsNode) {
  Write-Host "pnpm install (raiz)..." -ForegroundColor Cyan
  Push-Location $RepoRoot
  try {
    pnpm install
  }
  finally {
    Pop-Location
  }
}

if ($InstalarDepsApi) {
  Write-Host "pip install API (apps/api-python)..." -ForegroundColor Cyan
  Push-Location $ApiDir
  try {
    if (Test-Path ".\.venv\Scripts\Activate.ps1") {
      & ".\.venv\Scripts\Activate.ps1"
    }
    pip install -e ".[dev]"
  }
  finally {
    Pop-Location
  }
}

$apiCmd = "if (Test-Path .\.venv\Scripts\Activate.ps1) { . .\.venv\Scripts\Activate.ps1 }; python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
Start-FluxoWindow -Title "Fluxo API :8000" -WorkingDirectory $ApiDir -Command $apiCmd

if (-not $ApenasApi) {
  Start-FluxoWindow -Title "Fluxo web-next :3000" -WorkingDirectory $RepoRoot -Command "pnpm dev:web"
  if (-not $SemAdmin) {
    Start-FluxoWindow -Title "Fluxo admin-web :3001" -WorkingDirectory $RepoRoot -Command "pnpm dev:admin"
  }
}

if ($ComWorker) {
  $wCmd = "if (Test-Path .\.venv\Scripts\Activate.ps1) { . .\.venv\Scripts\Activate.ps1 }; python -m worker.main"
  Start-FluxoWindow -Title "Fluxo worker-python" -WorkingDirectory $WorkerDir -Command $wCmd
}

if ($ComMinio) {
  if (Test-Path -LiteralPath $MinioScript) {
    Start-Process powershell -WorkingDirectory (Split-Path -LiteralPath $MinioScript) -ArgumentList @(
      "-NoExit", "-NoProfile", "-File", $MinioScript
    )
  }
  else {
    Write-Warning "Nao encontrado: $MinioScript"
  }
}

Write-Host ""
Write-Host "Janelas abertas. URLs:" -ForegroundColor Green
Write-Host "  Web cliente:  http://localhost:3000"
if (-not $SemAdmin -and -not $ApenasApi) { Write-Host "  Admin:        http://localhost:3001" }
Write-Host "  API:          http://127.0.0.1:8000  | health: /health/db"
if ($ComWorker) { Write-Host "  Worker:       log na janela do worker" }
if ($ComMinio) { Write-Host "  MinIO:        http://127.0.0.1:9001 (minioadmin/minioadmin)" }
Write-Host ""
Write-Host "Documentacao: docs/operations/fluxo-local-apps.md" -ForegroundColor Gray
