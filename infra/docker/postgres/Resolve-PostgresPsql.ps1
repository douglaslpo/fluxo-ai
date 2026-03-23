# Carregado por apply-all-migrations.ps1 e setup-local-postgres.ps1 (dot-source).
# Variavel opcional: FLUXO_PSQL_EXE = caminho completo para psql.exe

function Get-FluxoPsqlExecutable {
  if ($env:FLUXO_PSQL_EXE -and (Test-Path -LiteralPath $env:FLUXO_PSQL_EXE)) {
    return (Resolve-Path -LiteralPath $env:FLUXO_PSQL_EXE).Path
  }

  $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
  if (-not $cmd) { $cmd = Get-Command psql -ErrorAction SilentlyContinue }
  if ($cmd) { return $cmd.Source }

  $candidates = @()
  foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
    if (-not $base) { continue }
    $pgRoot = Join-Path $base "PostgreSQL"
    if (-not (Test-Path -LiteralPath $pgRoot)) { continue }
    Get-ChildItem -Path $pgRoot -Directory -ErrorAction SilentlyContinue | ForEach-Object {
      $exe = Join-Path $_.FullName "bin\psql.exe"
      if (Test-Path -LiteralPath $exe) {
        $parsed = $null
        $ver = $null
        if ([System.Version]::TryParse($_.Name, [ref]$parsed)) {
          $ver = $parsed
        }
        $candidates += [pscustomobject]@{ Ver = $ver; Exe = $exe }
      }
    }
  }

  $pick = $candidates |
    Sort-Object { if ($null -ne $_.Ver) { $_.Ver } else { [version]'0.0' } } -Descending |
    Select-Object -First 1

  if ($pick) { return $pick.Exe }
  return $null
}
