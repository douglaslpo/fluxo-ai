<#
.SYNOPSIS
  Cria a base `fluxoai` e o utilizador `fluxoai` no Postgres local (padrao deste repo).

.DESCRIPTION
  Usa o superuser `postgres` / senha `postgres` por defeito.
  Depois pode correr: $env:DATABASE_URL = 'postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'; .\apply-all-migrations.ps1

.PARAMETER PostgresUrl
  URL do servidor para ligar como superuser (default: postgres@localhost:5432/postgres).

.EXAMPLE
  .\setup-local-postgres.ps1

.EXAMPLE
  .\setup-local-postgres.ps1 -PostgresUrl "postgresql://postgres:OUTRA@127.0.0.1:5432/postgres"
#>
param(
  [string]$PostgresUrl = "postgresql://postgres:postgres@127.0.0.1:5432/postgres"
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$sqlRole = Join-Path $here "setup-local-fluxoai-db.sql"
$sqlExt = Join-Path $here "setup-local-postgres-extensions.sql"
. (Join-Path $here "Resolve-PostgresPsql.ps1")

function Get-PostgresUrlForDatabase {
  param([string]$Url, [string]$DatabaseName)
  if ($Url -match '^(postgresql?://[^/?#]+/)([^/?#]+)(.*)$') {
    return $Matches[1] + $DatabaseName + $Matches[3]
  }
  throw "URL Postgres invalida (esperado .../nome_bd): $Url"
}

$psqlExe = Get-FluxoPsqlExecutable
if (-not $psqlExe) {
  Write-Error (
    "psql.exe nao encontrado. Adicione PostgreSQL\bin ao PATH, defina FLUXO_PSQL_EXE, " +
    "ou instale o cliente em https://www.postgresql.org/download/windows/"
  )
}

Write-Host "A usar psql: $psqlExe" -ForegroundColor DarkGray
Write-Host "A aplicar role fluxoai (setup-local-fluxoai-db.sql)..." -ForegroundColor Cyan
& $psqlExe $PostgresUrl -v ON_ERROR_STOP=1 -f $sqlRole

Write-Host "A verificar / criar base de dados fluxoai..." -ForegroundColor Cyan
$checkDb = & $psqlExe $PostgresUrl -tAc "SELECT 1 FROM pg_database WHERE datname = 'fluxoai'"
if ($checkDb -match "1") {
  Write-Host "Base fluxoai ja existe (dados mantidos)." -ForegroundColor Green
}
else {
  & $psqlExe $PostgresUrl -v ON_ERROR_STOP=1 -c "CREATE DATABASE fluxoai OWNER fluxoai;"
  Write-Host "Base fluxoai criada." -ForegroundColor Green
}

# BD criada antes com outro owner (ex.: postgres) -> fluxoai nao cria tabelas em public (PG15+)
Write-Host "A garantir OWNER da BD fluxoai = fluxoai..." -ForegroundColor Cyan
& $psqlExe $PostgresUrl -v ON_ERROR_STOP=1 -c "ALTER DATABASE fluxoai OWNER TO fluxoai;"

# pgcrypto (001) e pg_trgm (007) precisam de superuser na primeira criacao
$fluxoSuperUrl = Get-PostgresUrlForDatabase -Url $PostgresUrl -DatabaseName "fluxoai"
Write-Host "A instalar extensoes na BD fluxoai (como superuser)..." -ForegroundColor Cyan
& $psqlExe $fluxoSuperUrl -v ON_ERROR_STOP=1 -f $sqlExt

Write-Host ""
Write-Host "Seguinte: migracoes" -ForegroundColor Yellow
Write-Host '  $env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"'
Write-Host "  .\apply-all-migrations.ps1"
