---
name: paperclip-windows-db-workaround
description: Resolve falha do embedded PostgreSQL do Paperclip em Windows com usuário/acento no profile. Use quando pnpm dev falhar em initdb com "invalid byte sequence for encoding UTF8" e código 1.
---

# Paperclip Windows DB Workaround

## Sintoma

Erro ao iniciar `pnpm dev`:

- `Failed to initialize embedded PostgreSQL cluster ...`
- `Postgres init script exited with code 1`
- `invalid byte sequence for encoding "UTF8"...`

## Causa provável

Em Windows com perfil contendo caracteres acentuados, o fluxo de `embedded-postgres` pode falhar no `initdb` pós-inicialização.

## Solução recomendada

Usar PostgreSQL externo (local/serviço) em vez do embutido.

## Passo a passo

1. Instalar PostgreSQL local (ou usar instância remota).
2. Criar base e usuário:
   - database: `paperclip`
   - user: `paperclip`
   - senha: `paperclip`
3. Definir variáveis no PowerShell antes de subir:
   - `$env:DATABASE_URL='postgres://paperclip:paperclip@127.0.0.1:5432/paperclip'`
   - `$env:PORT='3101'` (quando `3100` estiver ocupada)
4. Subir Paperclip:
   - `powershell -NoProfile -ExecutionPolicy Bypass -File "scripts/start-paperclip-windows.ps1" -DatabaseUrl "postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"`
5. Validar:
   - `curl http://localhost:3101/api/health`

## Alternativas

- Rodar Paperclip em Linux/WSL para manter embedded DB.
- Usar Docker quickstart quando Docker estiver disponível.
