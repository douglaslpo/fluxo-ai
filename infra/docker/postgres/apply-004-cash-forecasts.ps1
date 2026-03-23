<#
.SYNOPSIS
  Aplica migracao 004 (tabela cash_forecasts).

.EXAMPLE
  $env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-004-cash-forecasts.ps1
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
$sqlFile = Join-Path $here "init\004_cash_forecasts.sql"

if (-not (Test-Path $sqlFile)) { Write-Error "Arquivo nao encontrado: $sqlFile"; exit 1 }

if ($UseDockerExec) {
  Get-Content $sqlFile -Raw | docker exec -i $ContainerName psql -U $DbUser -d $DbName -v ON_ERROR_STOP=1
  Write-Host "OK."
  exit 0
}

if (-not $DatabaseUrl) {
  Write-Host "Defina DATABASE_URL ou use -UseDockerExec."
  exit 1
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) { Write-Error "psql nao encontrado."; exit 1 }

& psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $sqlFile
Write-Host "OK."
