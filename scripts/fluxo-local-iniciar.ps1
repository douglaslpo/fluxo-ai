<#
.SYNOPSIS
  Sobe infra Docker (Postgres, Redis, MinIO), espera o Postgres e aplica todas as migrações.

.DESCRIPTION
  Pensado para Windows. A raiz do repositório é deduzida a partir desta pasta (scripts\..).

.PARAMETER PularMigracoes
  Apenas docker compose up -d (não executa apply-all-migrations).

.PARAMETER SomenteMigracoes
  Não sobe Docker; só aplica SQL (container já deve estar a correr).

.PARAMETER ComApi
  Abre uma nova janela PowerShell com uvicorn na API (porta 8000).

.PARAMETER TempoEsperaPostgresSeg
  Timeout para pg_isready (default 60).

.EXAMPLE
  .\scripts\fluxo-local-iniciar.ps1

.EXAMPLE
  .\scripts\fluxo-local-iniciar.ps1 -ComApi

.EXAMPLE
  .\scripts\fluxo-local-iniciar.ps1 -SomenteMigracoes
#>
param(
  [switch]$PularMigracoes,
  [switch]$SomenteMigracoes,
  [switch]$ComApi,
  [int]$TempoEsperaPostgresSeg = 60,
  [string]$ContainerName = "fluxoai-postgres",
  [string]$ComposeFileRel = "infra\docker\docker-compose.yml"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ComposeFile = Join-Path $RepoRoot $ComposeFileRel
$ApplyAll = Join-Path $RepoRoot "infra\docker\postgres\apply-all-migrations.ps1"

function Test-DockerAvailable {
  $null = Get-Command docker -ErrorAction Stop
}

function Wait-PostgresReady {
  param([int]$MaxSeconds)
  $deadline = (Get-Date).AddSeconds($MaxSeconds)
  Write-Host "A aguardar Postgres ($ContainerName)..." -ForegroundColor Yellow
  while ((Get-Date) -lt $deadline) {
    docker exec $ContainerName pg_isready -U fluxoai -d fluxoai 2>$null
    if ($LASTEXITCODE -eq 0) {
      Write-Host "Postgres pronto." -ForegroundColor Green
      return
    }
    Start-Sleep -Seconds 2
  }
  Write-Error "Timeout: Postgres nao respondeu em $MaxSeconds s. Verifique: docker ps, docker logs $ContainerName"
}

Write-Host "=== Fluxo AI — ambiente local ===" -ForegroundColor Green
Write-Host "Repo: $RepoRoot"

if (-not (Test-Path $ComposeFile)) {
  Write-Error "Compose nao encontrado: $ComposeFile"
}

if (-not $SomenteMigracoes) {
  Test-DockerAvailable
  Write-Host "Docker Compose up (-d)..." -ForegroundColor Cyan
  Push-Location (Split-Path $ComposeFile -Parent)
  try {
    docker compose -f (Split-Path $ComposeFile -Leaf) up -d
    if ($LASTEXITCODE -ne 0) {
      Write-Error "docker compose up falhou (exit $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }
  Wait-PostgresReady -MaxSeconds $TempoEsperaPostgresSeg
}

if (-not $PularMigracoes) {
  if (-not (Test-Path $ApplyAll)) {
    Write-Error "Script de migracoes nao encontrado: $ApplyAll"
  }
  Write-Host "Aplicar todas as migracoes SQL..." -ForegroundColor Cyan
  & $ApplyAll -UseDockerExec -ContainerName $ContainerName
  if (-not $?) {
    Write-Error "apply-all-migrations falhou"
  }
}

Write-Host ""
Write-Host "Infra + BD: OK." -ForegroundColor Green
Write-Host @"

Proximos passos (manual ou noutro terminal):
  1) API:  cd apps\api-python
           pip install -e ".[dev]"
           python -m uvicorn app.main:app --reload --port 8000
  2) Web:  na raiz: pnpm install && pnpm dev:web  → http://localhost:3000
  3) Worker (opcional): cd apps\worker-python && pip install -r requirements.txt (se existir) ou deps do README; python -m worker.main
  4) Saude API: GET http://127.0.0.1:8000/health/db

Documentacao: docs\operations\fluxo-local-windows.md
"@ -ForegroundColor Gray

if ($ComApi) {
  $apiDir = Join-Path $RepoRoot "apps\api-python"
  Write-Host "A abrir janela com API (uvicorn)..." -ForegroundColor Cyan
  Start-Process powershell -WorkingDirectory $apiDir -ArgumentList @(
    "-NoExit", "-NoProfile", "-Command",
    "Write-Host 'API Fluxo — uvicorn :8000' -ForegroundColor Green; python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
  )
}
