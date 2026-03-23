<#
.SYNOPSIS
  Inicia o MinIO local (S3-compativel) alinhado ao docker-compose do projeto.

.DESCRIPTION
  API S3 na porta 9000, consola Web na 9001.
  Credenciais padrao (iguais ao infra/docker): minioadmin / minioadmin

  Requer MinIO no PATH (ex.: winget install MinIO.Server) ou passe -MinioExe.

.EXAMPLE
  .\scripts\start-minio-local.ps1
#>
param(
  [string]$DataDir = "",
  [string]$MinioExe = "minio",
  [string]$ListenConsole = ":9001"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

if (-not $DataDir) {
  $DataDir = Join-Path $RepoRoot "infra\local-minio\data"
}
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$DataDir = (Resolve-Path $DataDir).Path

$env:MINIO_ROOT_USER = "minioadmin"
$env:MINIO_ROOT_PASSWORD = "minioadmin"

$bin = Get-Command $MinioExe -ErrorAction SilentlyContinue
if (-not $bin) {
  Write-Host "MinIO nao encontrado no PATH."
  Write-Host "Instale: winget install MinIO.Server --accept-package-agreements"
  Write-Host "Depois feche e reabra o terminal."
  exit 1
}

Write-Host "MinIO - dados: $DataDir" -ForegroundColor Green
Write-Host "API S3: http://127.0.0.1:9000 | Consola: http://127.0.0.1$ListenConsole" -ForegroundColor Cyan
Write-Host "Usuario: $env:MINIO_ROOT_USER | Senha: $env:MINIO_ROOT_PASSWORD" -ForegroundColor Yellow
Write-Host "Fluxo API: FLUXO_MINIO_ENDPOINT=localhost:9000 (ver app/config.py)" -ForegroundColor Gray
Write-Host ""

# Igual ao docker-compose MinIO: API :9000, consola em ListenConsole
& $MinioExe server $DataDir --console-address $ListenConsole
