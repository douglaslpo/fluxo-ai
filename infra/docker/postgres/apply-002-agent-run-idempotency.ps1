<#
.SYNOPSIS
  Aplica a migracao 002 (tabela agent_run_idempotency) no PostgreSQL da API Fluxo.

.DESCRIPTION
  Ambientes com volume Docker criado antes da 002 nao rodam init novamente.
  Use este script apos subir o compose, ou aponte DATABASE_URL para seu Postgres local.

.EXAMPLE
  .\apply-002-agent-run-idempotency.ps1
  # Usa $env:DATABASE_URL (ex.: postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai)

.EXAMPLE
  Get-Content .\init\002_agent_run_idempotency.sql -Raw | docker exec -i fluxoai-postgres psql -U fluxoai -d fluxoai -v ON_ERROR_STOP=1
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
$sqlFile = Join-Path $here "init\002_agent_run_idempotency.sql"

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
Defina DATABASE_URL ou use -UseDockerExec com o container Postgres do compose.

Exemplos:
  `$env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-002-agent-run-idempotency.ps1

  .\apply-002-agent-run-idempotency.ps1 -UseDockerExec
"@
  exit 1
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) {
  Write-Error "psql nao encontrado no PATH. Instale PostgreSQL client tools ou use -UseDockerExec."
  exit 1
}

Write-Host "Aplicando $sqlFile ..."
& psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $sqlFile
Write-Host "OK."
