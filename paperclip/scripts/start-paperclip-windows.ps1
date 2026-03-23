param(
    [string]$DatabaseUrl = "",
    [int]$Port = 3100,
    [int]$TimeoutSec = 120
)

$ErrorActionPreference = "Stop"

function Test-CommandExists {
    param([string]$Name)
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Write-Info {
    param([string]$Message)
    Write-Host "[paperclip-start] $Message" -ForegroundColor Cyan
}

$paperclipRoot = Split-Path -Path $PSScriptRoot -Parent
$healthUrl = "http://127.0.0.1:$Port/api/health"
$logDir = Join-Path $paperclipRoot ".paperclip-startup"
$stdoutLog = Join-Path $logDir "paperclip-dev.stdout.log"
$stderrLog = Join-Path $logDir "paperclip-dev.stderr.log"

if (-not (Test-Path $paperclipRoot)) {
    throw "Diretório do Paperclip não encontrado: $paperclipRoot"
}

if (-not (Test-CommandExists "node")) {
    throw "Node.js não encontrado no PATH."
}

if (-not (Test-CommandExists "pnpm")) {
    throw "pnpm não encontrado no PATH."
}

# Em Windows, o embedded PostgreSQL pode falhar em perfis com acentos.
# Este script exige DATABASE_URL para usar PostgreSQL externo e iniciar com previsibilidade.
if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    $DatabaseUrl = $env:DATABASE_URL
}

if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    throw "Informe -DatabaseUrl ou defina DATABASE_URL. Exemplo: postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"
}

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir | Out-Null
}

try {
    $health = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 2
    if ($health.status -eq "ok") {
        Write-Info "Paperclip já está saudável em $healthUrl"
        exit 0
    }
} catch {
    # segue para iniciar
}

Write-Info "Iniciando Paperclip em background..."

$command = @"
`$env:DATABASE_URL = '$DatabaseUrl'
`$env:PORT = '$Port'
Set-Location '$paperclipRoot'
pnpm dev
"@

$process = Start-Process `
    -FilePath "powershell" `
    -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", $command `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutLog `
    -RedirectStandardError $stderrLog `
    -PassThru

Write-Info "Processo iniciado (PID: $($process.Id)). Aguardando healthcheck..."

$deadline = (Get-Date).AddSeconds($TimeoutSec)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    try {
        $health = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 2
        if ($health.status -eq "ok") {
            Write-Info "Paperclip pronto em http://127.0.0.1:$Port"
            Write-Info "Logs: $stdoutLog e $stderrLog"
            exit 0
        }
    } catch {
        if ($process.HasExited) {
            Write-Host "[paperclip-start] Processo encerrou com código $($process.ExitCode)." -ForegroundColor Red
            if (Test-Path $stderrLog) {
                Write-Host "[paperclip-start] Últimas linhas de stderr:" -ForegroundColor Yellow
                Get-Content -Path $stderrLog -Tail 40
            }
            exit 1
        }
    }
}

Write-Host "[paperclip-start] Timeout aguardando healthcheck em $healthUrl." -ForegroundColor Red
Write-Host "[paperclip-start] Verifique logs em $stdoutLog e $stderrLog" -ForegroundColor Yellow
exit 1
