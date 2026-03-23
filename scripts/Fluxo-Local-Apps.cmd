@echo off
REM Abre API + web + admin em janelas PowerShell (BD Redis/Postgres locais).
REM Opcoes: passar para o ps1, ex. Fluxo-Local-Apps.cmd -ComWorker
cd /d "%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0fluxo-local-apps.ps1" %*
