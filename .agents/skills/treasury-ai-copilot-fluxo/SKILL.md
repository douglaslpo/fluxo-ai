---
name: treasury-ai-copilot-fluxo
description: Implementar ou integrar o copiloto de tesouraria (caixa realizado e projetado com IA) no Fluxo AI — presets, task types, UI web-next e plugins Paperclip.
---

# Treasury AI Copilot — Fluxo de caixa

Use esta skill quando:

- Precisar evoluir telas **Caixa + IA** ou **Projeção + IA** (`/fluxo-real-ia`, `/fluxo-projetado-ia`).
- Ajustar **playbook presets** ou **payload** de tarefas para o agente `treasury-ai-copilot`.
- Conectar **Paperclip** (tools, wakeup, callback) a `cashflow_realized_ai_review` / `cashflow_projected_ai_review`.

## Fonte de verdade

1. `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md` — contratos `agent_key`, `task_type`, presets.
2. `apps/api-python/app/routers/agents.py` — `cashflow-realized-ai`, `cashflow-projected-ai` e `suggestedApis`.
3. `apps/web-next/features/treasury-ai/` — UI e constantes em `lib/domain/agents/treasury-ai.ts`; hub `/fluxo-real-ia`: `FluxoRealIaExtensionsHub.tsx`, prop `extensionsHub` em `TreasuryAiFlowPage`.
4. Paperclip: `paperclip/packages/plugins/examples/plugin-fluxo-treasury-read` (leitura) + `plugin-fluxo-ai-bridge` (`report-run-to-fluxo`); doc `docs/integrations/paperclip-fluxo-real-ia-agentes.md`.
5. Domínio geral: `.cursor/skills/fluxo-caixa-domain/` e `docs/fluxo-de-caixa/guia-cliente-fluxo-realizado-projetado.md`.
6. Skill complementar: `.agents/skills/fluxo-real-ia-hub/SKILL.md`.

## Checklist de implementação

- [ ] Presets e extras na API alinhados às rotas reais (tenant no path).
- [ ] UI não promete automação sem `dispatch`/Paperclip configurado.
- [ ] Payload da tarefa inclui `playbookPresetKey` para o executor inferir tools.
- [ ] Documentar mudanças em `docs/fluxo-de-caixa/evolucao-do-conhecimento.md`.

## Inovação (diretrizes)

- Preferir **insights acionáveis** (próximo passo, risco, confiança) sobre texto genérico.
- Manter **estados vazios** educativos quando não houver dados ou RAG.
- Respeitar **multi-tenant** e auditoria em qualquer escrita via agente.
