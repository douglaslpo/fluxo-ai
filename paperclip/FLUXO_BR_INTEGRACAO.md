# Fluxo AI (Brasil) — integração com este monorepo Paperclip

Este ficheiro orienta quem trabalha **só no repositório Paperclip** a encontrar a documentação canónica no projeto **Fluxo AI** (irmão no workspace ou clone lado a lado).

## Documentos principais

| Tema | Caminho no repo Fluxo AI |
|------|---------------------------|
| Stack completa (Docker, portas) | `docs/operations/fluxo-paperclip-full-stack.md` |
| Identidade / tenant / JWT | `docs/operations/identity-access-fluxo-paperclip.md` |
| Agente tesouraria + presets | `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md` |
| Página caixa real + IA + extensões | `docs/integrations/paperclip-fluxo-real-ia-agentes.md` |
| APIs de leitura (tools) | `docs/integrations/paperclip-fluxo-read-apis.md` |
| Callback de runs | `docs/integrations/paperclip-fluxo-callback.md` |

## Plugins de exemplo (neste monorepo)

- `packages/plugins/examples/plugin-fluxo-treasury-read`
- `packages/plugins/examples/plugin-fluxo-ai-bridge`
- `packages/plugins/examples/plugin-fluxo-reconciliation`

## Skill Cursor (repo Fluxo)

`.agents/skills/fluxo-paperclip-stack/SKILL.md` e `.agents/skills/treasury-ai-copilot-fluxo/SKILL.md`.

## Agentes Paperclip (adapter Cursor, dev local)

Manifesto + script na raiz do repo Fluxo AI: `docs/operations/paperclip-seed-agentes-fluxo-cursor.md` e `scripts/paperclip-seed-fluxo-agents.mjs` (cria vários agentes com `adapterType: cursor` e instruções nas skills `.agents` / `.cursor`).
