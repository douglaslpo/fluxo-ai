---
name: fluxo-paperclip-agent-factory
description: Fábrica de agentes Paperclip para Fluxo AI — manifesto JSON, seed idempotente, convenções fluxoAgentKey, adapters (cursor/gemini_local) e alinhamento com skills .agents e .cursor.
---

# Fábrica de agentes Fluxo AI ↔ Paperclip

## Objetivo

Padronizar **criação automática** de agentes Paperclip que automatizam a plataforma Fluxo (código, integração, operações), com **um manifesto** (`fluxo-paperclip-agentes-cursor-seed.json`) e **um script** (`scripts/paperclip-seed-fluxo-agents.mjs`).

## Fontes canónicas

| Artefacto | Caminho |
|-----------|---------|
| Manifesto de agentes | `docs/operations/fluxo-paperclip-agentes-cursor-seed.json` |
| Script de seed | `scripts/paperclip-seed-fluxo-agents.mjs` |
| Doc de execução | `docs/operations/paperclip-seed-agentes-fluxo-cursor.md` |
| Skill consumo API | `.agents/skills/paperclip-consumo-integracao/SKILL.md` |
| Skill criação Paperclip (UI/API) | `paperclip/skills/paperclip-create-agent/SKILL.md` |

## Requisitos do seed

1. Paperclip a correr (`PAPERCLIP_API_BASE`, default `http://127.0.0.1:3100`).
2. Modo **`local_trusted`** (dev local) — o script **não** envia `Authorization`; o actor é board implícito.
3. Pelo menos **uma empresa** criada (onboarding no browser).
4. Para **adapter `cursor`**: `agent` (Cursor CLI) no PATH; autenticação típica com **`agent login`** na mesma máquina/utilizador que o Paperclip (sessão local; `CURSOR_API_KEY` só opcional/CI) — **test now** na UI.

## Variáveis de ambiente

| Variável | Descrição |
|----------|-----------|
| `PAPERCLIP_API_BASE` | URL base da API Paperclip (sem barra final). |
| `WORKSPACE_ROOT` | Raiz do monorepo Fluxo; vira `adapterConfig.cwd` e base para `instructionsFile`. |
| `FLUXO_COMPANY_PREFIX` | `issuePrefix` da empresa (ex. `VUR`); se vazio, usa a primeira empresa. |
| `FLUXO_AGENT_MANIFEST` | Caminho alternativo ao JSON do manifesto. |

## Schema do manifesto (por agente)

- **`name`**, **`role`**, **`title`**, **`icon`**, **`capabilities`**: texto; `icon` deve ser um de `AGENT_ICON_NAMES` no Paperclip (`paperclip/packages/shared/src/constants.ts`).
- **`instructionsFile`**: caminho **relativo** a `WORKSPACE_ROOT` para o ficheiro de instruções (ex. `.agents/skills/.../SKILL.md`).
- **`metadata`**: objeto livre; use **`fluxoAgentKey`** (string única) para o script **ignorar** duplicados em re-execuções.
- **`adapterType`** (opcional): default `cursor`. Outros: `gemini_local`, `process`, etc., conforme instância Paperclip.
- **`adapterConfig`** (opcional): objeto fundido sobre a configuração padrão do script (mantém `cwd`, `instructionsFilePath` salvo override explícito).

## Convenções `fluxoAgentKey`

- Prefixo sugerido: `fluxo-` + área (`rag`, `postgres`, `playbooks`, …).
- Uma chave por “função” de automação; não reutilizar entre agentes distintos.
- Se alterar o papel de um agente, **mude a chave** ou apague o agente manualmente na UI antes de re-seed.

## Idempotência

O script ignora criação se já existir agente com o mesmo **`metadata.fluxoAgentKey`** ou o mesmo **`name`**.

## Integração com Fluxo API (produto)

- Handoff: `POST /v1/agents/tasks` + `POST /v1/agents/tasks/{id}/dispatch` — ver regra de projeto e `paperclip-consumo-integracao`.
- Callbacks: `POST /v1/agents/tasks/{task_id}/runs` com `FLUXO_PAPERCLIP_CALLBACK_API_KEY` quando aplicável.

## Governança Paperclip

- Criação via API também pode exigir permissões de board ou `canCreateAgents` — o seed em `local_trusted` contorna para dev; em produção use fluxo documentado em `paperclip-create-agent`.

## Quando usar esta skill

- Adicionar novos agentes ao manifesto.
- Mudar adapter default (ex.: `gemini_local` em CI com `GEMINI_API_KEY`).
- Documentar evolução da “fábrica” para o resto da equipa.
