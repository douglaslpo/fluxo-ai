# Paperclip local — agentes Fluxo com adapter **Cursor**

Este fluxo alinha os agentes do Paperclip com as skills em **`.agents/skills/`** e **`.cursor/skills/`** do repositório **Apresentar**, usando o adapter **`cursor`** (Cursor CLI `agent`).

## Pré-requisitos

1. Paperclip em **`local_trusted`** (padrão do `pnpm dev` local).
2. Instância a responder em **`http://127.0.0.1:3100`** (ou defina `PAPERCLIP_API_BASE`).
3. Pelo menos **uma empresa** criada (onboarding no browser).
4. **Cursor CLI**: comando `agent` no `PATH`; autenticação via **`CURSOR_API_KEY`** ou `agent login` (o “Adapter environment check” na UI faz o probe).

## O que é criado

O manifesto [`fluxo-paperclip-agentes-cursor-seed.json`](./fluxo-paperclip-agentes-cursor-seed.json) define agentes com:

| Nome | Papel | Instruções (SKILL) |
|------|--------|-------------------|
| Treasury AI Copilot | `cfo` | `treasury-ai-copilot-fluxo` + `fluxoAgentKey` para API Fluxo |
| Fluxo Realizado IA Hub | `pm` | `fluxo-real-ia-hub` |
| Integrações Fluxo Web | `engineer` | `integrations-assistant-fluxo-web` |
| Stack Paperclip Fluxo | `devops` | `fluxo-paperclip-stack` |
| Domínio Fluxo Caixa | `researcher` | `.cursor/skills/fluxo-caixa-domain` |
| Apps Next.js Fluxo | `engineer` | `nextjs-developer` |
| Consumo Paperclip | `engineer` | `paperclip-consumo-integracao` |

Cada agente usa **`adapterConfig.cwd`** = raiz do monorepo **Apresentar** e **`instructionsFilePath`** relativo a esse diretório.

> **CEO no onboarding:** Se já criaste um agente “CEO” no assistente inicial, não é duplicado por este script. Para um CEO dedicado ao Cursor, cria manualmente na UI (**More Agent Adapter Types → Cursor CLI**) ou adiciona uma entrada no manifesto com `"role": "ceo"`.

## Executar o seed

Na raiz do repo **Apresentar** (onde estão `apps/`, `docs/`, `.agents/`):

```powershell
# Opcional: empresa pelo prefixo da URL (/VUR/dashboard → VUR)
$env:FLUXO_COMPANY_PREFIX = "VUR"

node scripts/paperclip-seed-fluxo-agents.mjs
```

Variáveis úteis:

| Variável | Descrição |
|----------|-----------|
| `PAPERCLIP_API_BASE` | URL base (default `http://127.0.0.1:3100`) |
| `WORKSPACE_ROOT` | Raiz do repo (default: diretório pai de `scripts/`) |
| `FLUXO_COMPANY_PREFIX` | `issuePrefix` da empresa (ex. `VUR`) |
| `FLUXO_AGENT_MANIFEST` | Caminho alternativo ao JSON do manifesto |

O script **não** envia cabeçalho `Authorization`: em `local_trusted` o servidor trata o pedido como **board implícito**.

## Depois do seed

1. Abrir **Paperclip** → empresa → cada agente → **test now** no ambiente Cursor.
2. Definir **`CURSOR_API_KEY`** no ambiente do adapter (UI) ou no shell onde corre o `agent`, conforme documentação Cursor.
3. Para **Fluxo API** / tarefas: associar o agente `Treasury AI Copilot` (ou o que usar `fluxoAgentKey`) aos plugins `plugin-fluxo-treasury-read` e `plugin-fluxo-ai-bridge` — ver `docs/integrations/paperclip-fluxo-real-ia-agentes.md`.

## Referências

- `paperclip/FLUXO_BR_INTEGRACAO.md`
- `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md`
- `BLUEPRINT-PLATAFORMA-FLUXO-AI.md`
