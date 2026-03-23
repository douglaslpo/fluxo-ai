<#
.SYNOPSIS
  Aplica migracao 007 (pg_trgm + tabela webhook_delivery_failures).

.DESCRIPTION
  Necessario para: (1) matching fuzzy em conciliacao (word_similarity); (2) persistir falhas
  de webhook apos retries/DLQ no worker. Em hosts sem superuser, CREATE EXTENSION pode falhar —
  nesse caso use um banco com pg_trgm ja habilitado ou ajuste o SQL.

.EXAMPLE
  $env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-007-pg-trgm-webhook-failures.ps1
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
$sqlFile = Join-Path $here "init\007_pg_trgm_webhook_failures.sql"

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
