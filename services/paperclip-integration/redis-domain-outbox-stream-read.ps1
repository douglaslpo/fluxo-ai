<#
.SYNOPSIS
  Lê entradas recentes da Redis Stream gravada pelo worker (XADD após domain_outbox).

.DESCRIPTION
  Requer redis-cli no PATH. Defina FLUXO_REDIS_STREAM_KEY no worker (ex.: fluxo.domain.outbox.stream).
  Para consumo com grupo: XGROUP CREATE ... MKSTREAM e XREADGROUP (ver docs/architecture/domain-outbox.md).

.EXAMPLE
  .\redis-domain-outbox-stream-read.ps1 -StreamKey "fluxo.domain.outbox.stream"
#>
param(
  [string]$StreamKey = "fluxo.domain.outbox.stream",
  [string]$RedisUrl = "redis://127.0.0.1:6379",
  [int]$Count = 20
)

$ErrorActionPreference = "Stop"
$cli = Get-Command redis-cli -ErrorAction SilentlyContinue
if (-not $cli) {
  Write-Host "Instale redis-cli. Exemplo manual: redis-cli -u $RedisUrl XRANGE $StreamKey - + COUNT $Count"
  exit 1
}
Write-Host "XRANGE $StreamKey (últimas $Count entradas a partir do início do stream)..."
& redis-cli -u $RedisUrl XRANGE $StreamKey - + COUNT $Count
