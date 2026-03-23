@echo off
REM Infra Fluxo (+ Postgres Paperclip opcional) + janelas: Paperclip pnpm dev + API + web + admin.
REM Opções passam para o ps1, ex.: Fluxo-Full-Stack.cmd -SemPaperclip -ComWorker
cd /d "%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0fluxo-local-full-stack.ps1" %*
if errorlevel 1 (
  echo.
  echo Falhou — veja a mensagem acima.
  pause >nul
  exit /b 1
)
