<#
.SYNOPSIS
  Aplica seed-synthetic-demo.sql na base fluxoai (dados sinteticos para demos e analise).

.DESCRIPTION
  Reexecutavel: remove o tenant synthetic-marazul e recria. Ver docs/data/synthetic-seed-overview.md

.PARAMETER UseDockerExec
  Usa docker exec no container fluxoai-postgres (padrao apos compose up).

.PARAMETER DatabaseUrl
  postgresql://... quando usa psql local (defina $env:DATABASE_URL).

.EXAMPLE
  .\apply-seed-synthetic-demo.ps1 -UseDockerExec

.EXAMPLE
  $env:DATABASE_URL = 'postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-seed-synthetic-demo.ps1
#>
param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$ContainerName = "fluxoai-postgres",
  [string]$DbUser = "fluxoai",
  [string]$DbName = "fluxoai",
  [switch]$UseDockerExec
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$sqlPath = Join-Path $here "seed-synthetic-demo.sql"
if (-not (Test-Path $sqlPath)) {
  Write-Error "Ficheiro nao encontrado: $sqlPath"
}

. (Join-Path $here "Resolve-PostgresPsql.ps1")

Write-Host "Fluxo AI - seed sintetico (synthetic-marazul)" -ForegroundColor Green

if ($UseDockerExec) {
  Get-Content $sqlPath -Raw -Encoding UTF8 | docker exec -i $ContainerName psql -U $DbUser -d $DbName -v ON_ERROR_STOP=1
  if ($LASTEXITCODE -ne 0) {
    Write-Error "psql via docker falhou (exit $LASTEXITCODE)"
  }
}
else {
  if (-not $DatabaseUrl) {
    Write-Error "Defina DATABASE_URL ou use -UseDockerExec"
  }
  $psqlExe = Get-FluxoPsqlExecutable
  if (-not $psqlExe) {
    Write-Error "psql nao encontrado. Use -UseDockerExec ou instale PostgreSQL client."
  }
  & $psqlExe $DatabaseUrl -v ON_ERROR_STOP=1 -f $sqlPath
  if ($LASTEXITCODE -ne 0) {
    Write-Error "psql falhou (exit $LASTEXITCODE)"
  }
}

Write-Host "Seed concluido." -ForegroundColor Green
Write-Host "Login sugerido: synthetic.owner@fluxo.seed (POST /v1/auth/login)" -ForegroundColor Gray
Write-Host "Tenant slug: synthetic-marazul — copie o UUID em GET /v1/tenants apos login." -ForegroundColor Gray
