---
name: integrations-assistant-fluxo-web
description: Página /agentes no web-next — sessão unificada, presets de tarefa, dispatch Paperclip e bloco avançado de callback. Use ao evoluir integrações Fluxo×Paperclip na UI cliente.
---

# Assistente `/agentes`

## Fontes

1. `docs/ux/integracoes-agentes-assistente.md` — decisões de UX e passos.
2. `apps/web-next/app/agentes/page.tsx` — implementação.
3. `apps/web-next/lib/domain/agents/integration-presets.ts` — presets ↔ API `PLAYBOOK_PRESETS`.
4. `services/paperclip-integration/README.md` — variáveis `FLUXO_PAPERCLIP_*`.
5. `docs/integrations/paperclip-fluxo-callback.md` — callback e cURL.

## Regras

- Preservar **mesma sessão** que o resto do web-next (`loadFluxoSession` / `saveFluxoSession`).
- Novos presets: alinhar `agent_key`, `task_type`, `retrieval_query` e `micro_area` com `agents.py`.
- Callback/cURL: manter em secção **recolhida** por defeito — não bloquear o fluxo feliz.

## Skills relacionadas

- `fluxo-real-ia-hub`, `treasury-ai-copilot-fluxo`, `fluxo-paperclip-stack`.
