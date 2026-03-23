<#
.SYNOPSIS
  Exemplo: escutar eventos publicados pelo worker apos processar domain_outbox (Redis Pub/Sub).

.DESCRIPTION
  Requer redis-cli no PATH e Redis acessivel (ex.: docker compose infra).
  Canal default: fluxo.domain.outbox (sobrescreva com FLUXO_REDIS_PUBSUB_CHANNEL no worker).

.EXAMPLE
  redis-cli -u redis://127.0.0.1:6379 SUBSCRIBE fluxo.domain.outbox
#>
param(
  [string]$Channel = "fluxo.domain.outbox",
  [string]$RedisUrl = "redis://127.0.0.1:6379"
)

$ErrorActionPreference = "Stop"
$cli = Get-Command redis-cli -ErrorAction SilentlyContinue
if (-not $cli) {
  Write-Host "Instale redis-cli ou use: redis-cli -u $RedisUrl SUBSCRIBE $Channel"
  exit 1
}
& redis-cli -u $RedisUrl SUBSCRIBE $Channel
