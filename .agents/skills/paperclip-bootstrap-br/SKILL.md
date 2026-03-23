---
name: paperclip-bootstrap-br
description: Inicializa e valida o Paperclip localmente em ambiente brasileiro (R$ como moeda operacional). Use quando precisar subir o Paperclip, validar pré-requisitos, executar onboarding e checar saúde da instância.
---

# Paperclip Bootstrap BR

## Objetivo

Subir Paperclip local sem Docker e validar que está pronto para integração com a plataforma.

## Pré-requisitos

- Node.js 20+
- pnpm 9+
- Porta `3100` livre (ou disponibilidade para fallback em `3101`)

## Passo a passo

1. Entrar no diretório:
   - `cd paperclip`
2. Instalar dependências:
   - `pnpm install`
3. Rodar pelo script de bootstrap Windows:
   - `powershell -NoProfile -ExecutionPolicy Bypass -File "scripts/start-paperclip-windows.ps1" -DatabaseUrl "postgres://paperclip:paperclip@127.0.0.1:5432/paperclip"`
4. Validar saúde:
   - `curl http://localhost:3101/api/health`
5. Validar lista de empresas:
   - `curl http://localhost:3101/api/companies`

## Modos de execução recomendados

- Desenvolvimento rápido local:
  - `local_trusted`
- Acesso privado com login:
  - `pnpm dev --tailscale-auth` (authenticated/private)

## Critério de pronto

- `/api/health` responde `{"status":"ok"}`
- UI acessível em `http://localhost:3101` (ou `3100` se livre)
- Criação de company/projeto/issue funcionando

## Observações para BR e produto genérico

- Custos de operação no painel principal do produto devem ser exibidos em `R$`.
- Não acoplar bootstrap a um nicho específico; manter company/agent/playbook parametrizável por setor e mercado.
