@echo off
REM Executavel leve: sobe Docker + migrações (e opcionalmente API em nova janela).
REM Uso: duplo clique OU na pasta scripts:
REM   Fluxo-Local-Iniciar.cmd
REM   Fluxo-Local-Iniciar.cmd -ComApi
cd /d "%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0fluxo-local-iniciar.ps1" %*
if errorlevel 1 (
  echo.
  echo Falhou — veja a mensagem acima. Enter para fechar.
  pause >nul
  exit /b 1
)
