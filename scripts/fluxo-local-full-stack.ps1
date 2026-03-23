<#
.SYNOPSIS
  Sobe infra Fluxo (+ opcional Postgres Paperclip), depois abre janelas: Paperclip (pnpm dev), API, web-next, admin e opcionalmente worker.

.DESCRIPTION
  Objetivo: iterar Fluxo AI + Paperclip no mesmo ciclo local, com bases separadas (Fluxo :5432, Paperclip :5433).

  Pré-requisitos: Docker, Node 20+, pnpm, Python (API), `pnpm install` na raiz do monorepo Fluxo e em `paperclip/`.

.PARAMETER PularInfra
  Não executa docker compose (assume Postgres/Redis/MinIO já a correr).

.PARAMETER SemPaperclipPostgres
  Não sobe o serviço `paperclip-postgres` (profile paperclip). Use se o Paperclip já tiver outro DATABASE_URL.

.PARAMETER SemPaperclip
  Não abre a janela do Paperclip (`pnpm dev`).

.PARAMETER ComWorker
  Passa para fluxo-local-apps.ps1 — abre worker-python.

.PARAMETER ComMinio
  Passa para fluxo-local-apps.ps1 — script MinIO local se existir.

.PARAMETER TempoEsperaPostgresSeg
  Timeout para pg_isready nos dois Postgres (quando aplicável).

.EXAMPLE
  .\scripts\fluxo-local-full-stack.ps1

.EXAMPLE
  .\scripts\fluxo-local-full-stack.ps1 -PularInfra -SemPaperclipPostgres
#>
param(
  [switch]$PularInfra,
  [switch]$SemPaperclipPostgres,
  [switch]$SemPaperclip,
  [switch]$ComWorker,
  [switch]$ComMinio,
  [int]$TempoEsperaPostgresSeg = 90
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ComposeDir = Join-Path $RepoRoot "infra\docker"
$ComposeFile = Join-Path $ComposeDir "docker-compose.yml"
$FluxoPgContainer = "fluxoai-postgres"
$PaperclipPgContainer = "paperclip-dev-postgres"
$PaperclipRoot = Join-Path $RepoRoot "paperclip"
$AppsScript = Join-Path $RepoRoot "scripts\fluxo-local-apps.ps1"

function Wait-ContainerPostgresReady {
  param(
    [string]$ContainerName,
    [string]$User,
    [string]$Database,
    [int]$MaxSeconds
  )
  $deadline = (Get-Date).AddSeconds($MaxSeconds)
  Write-Host "A aguardar Postgres em $ContainerName..." -ForegroundColor Yellow
  while ((Get-Date) -lt $deadline) {
    docker exec $ContainerName pg_isready -U $User -d $Database 2>$null
    if ($LASTEXITCODE -eq 0) {
      Write-Host "  $ContainerName pronto." -ForegroundColor Green
      return
    }
    Start-Sleep -Seconds 2
  }
  Write-Error "Timeout: $ContainerName não respondeu em $MaxSeconds s."
}

function Start-FluxoWindow {
  param(
    [string]$Title,
    [string]$WorkingDirectory,
    [string]$Command
  )
  $full = "Write-Host '$Title' -ForegroundColor Cyan; Set-Location -LiteralPath '$WorkingDirectory'; $Command"
  Start-Process powershell -WorkingDirectory $WorkingDirectory -ArgumentList @(
    "-NoExit", "-NoProfile", "-Command", $full
  )
}

Write-Host "=== Fluxo AI + Paperclip - stack local ===" -ForegroundColor Green
Write-Host "Repo: $RepoRoot"

if (-not (Test-Path $ComposeFile)) {
  Write-Error "Compose não encontrado: $ComposeFile"
}

if (-not $PularInfra) {
  $null = Get-Command docker -ErrorAction Stop
  Push-Location $ComposeDir
  try {
    if ($SemPaperclipPostgres) {
      Write-Host "docker compose up -d (sem profile paperclip)..." -ForegroundColor Cyan
      docker compose -f (Split-Path $ComposeFile -Leaf) up -d
    }
    else {
      Write-Host "docker compose --profile paperclip up -d..." -ForegroundColor Cyan
      docker compose -f (Split-Path $ComposeFile -Leaf) --profile paperclip up -d
    }
    if ($LASTEXITCODE -ne 0) {
      Write-Error "docker compose falhou (exit $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }

  Wait-ContainerPostgresReady -ContainerName $FluxoPgContainer -User "fluxoai" -Database "fluxoai" -MaxSeconds $TempoEsperaPostgresSeg

  if (-not $SemPaperclipPostgres) {
    Wait-ContainerPostgresReady -ContainerName $PaperclipPgContainer -User "paperclip" -Database "paperclip" -MaxSeconds $TempoEsperaPostgresSeg
  }

  $ApplyAll = Join-Path $RepoRoot "infra\docker\postgres\apply-all-migrations.ps1"
  if (Test-Path $ApplyAll) {
    Write-Host "Migrações Fluxo (apply-all-migrations)..." -ForegroundColor Cyan
    & $ApplyAll -UseDockerExec -ContainerName $FluxoPgContainer
    if (-not $?) {
      Write-Error "apply-all-migrations falhou"
    }
  }
  else {
    Write-Warning "Script de migrações não encontrado: $ApplyAll"
  }
}

if (-not $SemPaperclip) {
  if (-not (Test-Path $PaperclipRoot)) {
    Write-Warning "Pasta paperclip nao encontrada em $PaperclipRoot - ignorando Paperclip."
  }
  else {
    $pcNodeModules = Join-Path $PaperclipRoot "node_modules"
    if (-not (Test-Path $pcNodeModules)) {
      Write-Host "paperclip/node_modules em falta - execute: cd paperclip; pnpm install" -ForegroundColor Yellow
    }
    else {
      Write-Host "A abrir Paperclip (pnpm dev) - defina BETTER_AUTH_SECRET em paperclip/.env" -ForegroundColor Cyan
      Start-FluxoWindow -Title "Paperclip - pnpm dev" -WorkingDirectory $PaperclipRoot -Command "pnpm dev"
    }
  }
}

$appsArgs = @()
if ($ComWorker) { $appsArgs += "-ComWorker" }
if ($ComMinio) { $appsArgs += "-ComMinio" }

Write-Host "A iniciar apps Fluxo (API + web + admin)..." -ForegroundColor Cyan
& $AppsScript @appsArgs
if (-not $?) {
  Write-Error "fluxo-local-apps.ps1 falhou"
}

Write-Host ""
Write-Host "Referência rápida:" -ForegroundColor Green
Write-Host "  Fluxo API:     http://127.0.0.1:8000"
Write-Host "  Web cliente:   http://localhost:3000"
Write-Host "  Admin:         http://localhost:3001"
if (-not $SemPaperclip) {
  Write-Host "  Paperclip:     ver terminal (tipicamente :3100 ou :3101 - confira paperclip/.env PORT)"
}
if (-not $SemPaperclipPostgres -and -not $PularInfra) {
  Write-Host "  Paperclip DB:  postgres://paperclip:paperclip@127.0.0.1:5433/paperclip"
}
Write-Host ""
Write-Host "Documentação: docs/operations/fluxo-paperclip-full-stack.md" -ForegroundColor Gray
Write-Host "Arquitetura conhecimento/agentes: docs/architecture/agent-knowledge-platform-evolution.md" -ForegroundColor Gray
