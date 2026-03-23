# Hub « Projeção + IA » (web-next)

Rota: `/fluxo-projetado-ia` (Next.js em `apps/web-next`).

## Objetivo

Oferecer a **mesma experiência simplificada** que `/fluxo-real-ia` (guia em linguagem leiga, sessão partilhada com `/entrada`, assistente em modo *lay*), aplicada ao **fluxo projetado** (caixa futuro), com **atalhos para Paperclip** e checklist local.

## Integrações

| Peça | Papel |
|------|--------|
| API Fluxo (`/v1/...`) | Projeção, login, tenant, criação/dispatch de tarefas de agente |
| `sessionStorage` / `localStorage` | Token, tenant, `lastAgentTaskId`, `paperclipAgentId`, **URL do painel Paperclip** |
| Paperclip UI (Vite) | Por omissão `http://localhost:5173` — configurável com `NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL` ou campo «Guardar endereço» |
| `/agentes` | Integrações técnicas, `?task=` pré-preenchido |

## Variáveis úteis

- `NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL` — URL base do painel Paperclip mostrada aos utilizadores (build-time no Next).

## Documentação relacionada

- `BLUEPRINT-PLATAFORMA-FLUXO-AI.md` — visão de produto e Paperclip
- `docs/operations/fluxo-paperclip-full-stack.md` — stack local
- `docs/fluxo-de-caixa/guia-cliente-realizado-vs-projetado.md` — realizado vs projetado
