<#
.SYNOPSIS
  Aplica todas as migrações SQL do Fluxo AI em ordem (001 → última).

.DESCRIPTION
  Lista centralizada em $MigrationFiles. Ao adicionar migracao 008, inclua o ficheiro em
  init\ e acrescente o nome nesta lista (ver também MIGRATIONS.md nesta pasta).

  Os scripts em init\ usam em geral IF NOT EXISTS / idempotência parcial; reexecutar
  costuma ser seguro para ambientes de dev. Em duvida, use backup antes em producao.

.PARAMETER UseDockerExec
  Envia SQL via docker exec no container fluxoai-postgres (recomendado apos compose up).

.PARAMETER DatabaseUrl
  URL postgresql://... quando nao usa Docker. O psql e procurado no PATH, em FLUXO_PSQL_EXE,
  ou em "Program Files\PostgreSQL\<versao>\bin\psql.exe".

.EXAMPLE
  .\apply-all-migrations.ps1 -UseDockerExec

.EXAMPLE
  $env:DATABASE_URL = 'postgres://fluxoai:fluxoai@127.0.0.1:5432/fluxoai'
  .\apply-all-migrations.ps1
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
$initDir = Join-Path $here "init"
. (Join-Path $here "Resolve-PostgresPsql.ps1")

# ---------------------------------------------------------------------------
# Ordem oficial — atualize ao criar 008_*.sql, 009_*.sql, ...
# ---------------------------------------------------------------------------
$MigrationFiles = @(
  "001_init.sql",
  "002_agent_run_idempotency.sql",
  "003_receivables_payables.sql",
  "004_cash_forecasts.sql",
  "005_domain_outbox.sql",
  "006_bank_reconciliation_lines.sql",
  "007_pg_trgm_webhook_failures.sql",
  "008_registration_and_passwords.sql",
  "009_demo_admin_user.sql"
)

function Invoke-OneMigration {
  param([string]$RelativeName)
  $sqlPath = Join-Path $initDir $RelativeName
  if (-not (Test-Path $sqlPath)) {
    Write-Error "Migracao nao encontrada: $sqlPath - ajuste apply-all-migrations.ps1 e MIGRATIONS.md"
  }
  Write-Host ""
  Write-Host ">>> Aplicando: $RelativeName" -ForegroundColor Cyan
  if ($UseDockerExec) {
    Get-Content $sqlPath -Raw | docker exec -i $ContainerName psql -U $DbUser -d $DbName -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Falha ao aplicar $RelativeName (docker exec psql exit $LASTEXITCODE)"
    }
  }
  else {
    if (-not $DatabaseUrl) {
      Write-Host "Defina DATABASE_URL ou use -UseDockerExec."
      Write-Host "Exemplo: .\apply-all-migrations.ps1 -UseDockerExec"
      exit 1
    }
    $psqlExe = Get-FluxoPsqlExecutable
    if (-not $psqlExe) {
      Write-Error (
        "psql.exe nao encontrado. Opcoes: " +
        "adicione PostgreSQL\*\bin ao PATH (ex.: C:\Program Files\PostgreSQL\16\bin); " +
        "ou defina `$env:FLUXO_PSQL_EXE para o caminho de psql.exe; " +
        "ou use .\apply-all-migrations.ps1 -UseDockerExec"
      )
    }
    Write-Host "    (psql: $psqlExe)" -ForegroundColor DarkGray
    & $psqlExe $DatabaseUrl -v ON_ERROR_STOP=1 -f $sqlPath
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Falha ao aplicar $RelativeName (psql exit $LASTEXITCODE)"
    }
  }
}

Write-Host "Fluxo AI - aplicar todas as migracoes ($($MigrationFiles.Count) ficheiros)" -ForegroundColor Green

foreach ($f in $MigrationFiles) {
  Invoke-OneMigration -RelativeName $f
}

Write-Host ""
Write-Host "Todas as migracoes concluidas com sucesso." -ForegroundColor Green
