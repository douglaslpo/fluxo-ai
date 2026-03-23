<#
.SYNOPSIS
  Smoke rápido da API Fluxo (health + Postgres / migração idempotência) sem Paperclip.

.EXAMPLE
  .\smoke-fluxo-api.ps1
  .\smoke-fluxo-api.ps1 -FluxoApiBase "http://127.0.0.1:8000"
#>
param(
  [string]$FluxoApiBase = "http://127.0.0.1:8000"
)

$ErrorActionPreference = "Stop"
$base = $FluxoApiBase.TrimEnd("/")

Write-Host "GET $base/health"
try {
  $h = Invoke-RestMethod -Uri "$base/health" -Method Get
  $h | ConvertTo-Json -Compress
} catch {
  Write-Error "Falha em /health: $_"
  exit 1
}

Write-Host "GET $base/health/db"
try {
  $db = Invoke-RestMethod -Uri "$base/health/db" -Method Get
  $db | ConvertTo-Json -Compress
  if ($null -ne $db.agent_run_idempotency_table -and -not $db.agent_run_idempotency_table) {
    Write-Warning "agent_run_idempotency_table=false — aplique 002_agent_run_idempotency.sql ou init Docker (ver docs)."
  }
} catch {
  Write-Error "Falha em /health/db (API rodando? Postgres configurado?): $_"
  exit 1
}

Write-Host "OK."
