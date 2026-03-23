<#
.SYNOPSIS
  Aplica seed-synthetic-padaria-joao.sql - tenant padaria-do-joao + admin@demo.com owner.

.DESCRIPTION
  Reexecutavel: apaga tenant padaria-do-joao (CASCADE) e recria dados sinteticos.
  Requer admin@demo.com na base. Migracoes 001+ (003 AR/AP, etc.).

.EXAMPLE
  $env:DATABASE_URL = 'postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-seed-padaria-joao.ps1

.EXAMPLE
  .\apply-seed-padaria-joao.ps1 -UseDockerExec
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
$sqlPath = Join-Path $here "seed-synthetic-padaria-joao.sql"
if (-not (Test-Path $sqlPath)) {
  Write-Error "Ficheiro nao encontrado: $sqlPath"
}

. (Join-Path $here "Resolve-PostgresPsql.ps1")

Write-Host 'Fluxo AI - seed sintetico (padaria-do-joao + admin@demo.com)' -ForegroundColor Green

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

Write-Host 'Seed concluido.' -ForegroundColor Green
Write-Host 'Login: admin@demo.com (senha demo apos migracao 008, ex. FluxoDemo!2025)' -ForegroundColor Gray
Write-Host 'Tenant: padaria-do-joao - visivel em GET /v1/tenants/my no web-next.' -ForegroundColor Gray
