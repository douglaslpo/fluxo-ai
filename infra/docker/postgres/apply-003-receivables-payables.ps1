<#
.SYNOPSIS
  Aplica a migracao 003 (tabelas receivables e payables) no PostgreSQL da API Fluxo.

.EXAMPLE
  $env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-003-receivables-payables.ps1

.EXAMPLE
  Get-Content .\init\003_receivables_payables.sql -Raw | docker exec -i fluxoai-postgres psql -U fluxoai -d fluxoai -v ON_ERROR_STOP=1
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
$sqlFile = Join-Path $here "init\003_receivables_payables.sql"

if (-not (Test-Path $sqlFile)) {
  Write-Error "Arquivo nao encontrado: $sqlFile"
  exit 1
}

if ($UseDockerExec) {
  Write-Host "Aplicando via docker exec em container $ContainerName ..."
  Get-Content $sqlFile -Raw | docker exec -i $ContainerName psql -U $DbUser -d $DbName -v ON_ERROR_STOP=1
  Write-Host "OK."
  exit 0
}

if (-not $DatabaseUrl) {
  Write-Host @"
Defina DATABASE_URL ou use -UseDockerExec.

  `$env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-003-receivables-payables.ps1
"@
  exit 1
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) {
  Write-Error "psql nao encontrado no PATH. Use -UseDockerExec."
  exit 1
}

Write-Host "Aplicando $sqlFile ..."
& psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $sqlFile
Write-Host "OK."
