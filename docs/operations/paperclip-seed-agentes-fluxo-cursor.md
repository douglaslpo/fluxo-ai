# Paperclip local — agentes Fluxo com adapter **Cursor**

Este fluxo alinha os agentes do Paperclip com as skills em **`.agents/skills/`** e **`.cursor/skills/`** do repositório Fluxo AI, usando por defeito o adapter **`cursor`** (Cursor CLI `agent`). O manifesto pode definir **`defaultAdapterType`** (todos os agentes novos) ou **`adapterType`** por agente. Para **só Gemini** (sem Cursor CLI / sem `agent login`), use **`gemini_local`**: `export FLUXO_PAPERCLIP_DEFAULT_ADAPTER=gemini_local` antes do seed e **`GEMINI_API_KEY`** (ou `GOOGLE_API_KEY`) no ambiente do Paperclip; agentes já criados com `cursor` têm de ser alterados na UI do Paperclip para `gemini_local`.

## Pré-requisitos

1. Paperclip em **`local_trusted`** (padrão do `pnpm dev` local).
2. Instância a responder em **`http://127.0.0.1:3100`** (ou defina `PAPERCLIP_API_BASE`).
3. Pelo menos **uma empresa** criada (onboarding no browser).
4. **Cursor CLI**: comando `agent` no `PATH`; autenticação típica com **`agent login`** na mesma máquina e utilizador que o Paperclip (sessão em `~/.cursor`, etc.). `CURSOR_API_KEY` é opcional (CI/headless). O “Adapter environment check” na UI faz o probe.

## O que é criado

O manifesto [`fluxo-paperclip-agentes-cursor-seed.json`](./fluxo-paperclip-agentes-cursor-seed.json) define **20 agentes** (áreas de automação da Fluxo AI). Cada entrada inclui **`metadata.fluxoAgentKey`** para o script **não duplicar** agentes ao reexecutar.

| Nome | Papel | Skill / instruções |
|------|--------|-------------------|
| Treasury AI Copilot | `cfo` | `treasury-ai-copilot-fluxo` |
| Fluxo Realizado IA Hub | `pm` | `fluxo-real-ia-hub` |
| Integrações Fluxo Web | `engineer` | `integrations-assistant-fluxo-web` |
| Stack Paperclip Fluxo | `devops` | `fluxo-paperclip-stack` |
| Domínio Fluxo Caixa | `researcher` | `.cursor/skills/fluxo-caixa-domain` |
| Apps Next.js Fluxo | `engineer` | `nextjs-developer` |
| Consumo Paperclip | `engineer` | `paperclip-consumo-integracao` |
| Financial Operations Expert | `cfo` | `financial-operations-expert` |
| Automação agentes Fluxo | `devops` | **`fluxo-paperclip-agent-factory`** (novo) |
| Operações domínio Fluxo | `devops` | **`fluxo-paperclip-operations-automation`** (novo) |
| Módulos plataforma Fluxo | `researcher` | `modulos-fluxo-caixa-plataforma` |
| RAG e ingestão Fluxo | `engineer` | `ai-rag-pipeline` |
| Demos dados sintéticos | `researcher` | `fluxo-synthetic-data-seed` |
| Playbooks Paperclip genéricos | `pm` | `paperclip-playbooks-genericos` |
| Bootstrap Paperclip BR | `devops` | `paperclip-bootstrap-br` |
| Backend API Python | `engineer` | `fullstack-developer` |
| Postgres e migrações | `devops` | `postgresql-database-engineering` |
| Identidade e acesso Fluxo | `devops` | **`fluxo-identity-access-paperclip`** (novo) |
| QA Python Fluxo | `qa` | `python-testing-patterns` |
| UX/UI produto Fluxo | `pm` | `ui-ux-pro-max` |

Cada agente usa **`adapterConfig.cwd`** = raiz do monorepo e **`instructionsFilePath`** relativo a esse diretório.

### Skills novas (`.agents/skills/`)

| Skill | Função |
|-------|--------|
| `fluxo-paperclip-agent-factory` | Manifesto JSON, seed, `fluxoAgentKey`, adapters opcionais |
| `fluxo-paperclip-operations-automation` | Outbox, webhooks, conciliação, callbacks, health |
| `fluxo-identity-access-paperclip` | Users/memberships Fluxo × Paperclip |

> **CEO no onboarding:** Se já criaste um agente “CEO” no assistente inicial, não é duplicado por este script. Para um CEO dedicado ao Cursor, cria manualmente na UI (**More Agent Adapter Types → Cursor CLI**) ou adiciona uma entrada no manifesto com `"role": "ceo"`.

## Executar o seed

Na raiz do repositório (onde estão `apps/`, `docs/`, `.agents/`):

```powershell
# Opcional: empresa pelo prefixo da URL (/VUR/dashboard → VUR)
$env:FLUXO_COMPANY_PREFIX = "VUR"

node scripts/paperclip-seed-fluxo-agents.mjs
```

Linux / macOS:

```bash
export FLUXO_COMPANY_PREFIX=VUR   # opcional
node scripts/paperclip-seed-fluxo-agents.mjs
```

Variáveis úteis:

| Variável | Descrição |
|----------|-----------|
| `PAPERCLIP_API_BASE` | URL base (default `http://127.0.0.1:3100`) |
| `WORKSPACE_ROOT` | Raiz do repo (default: diretório pai de `scripts/`) |
| `FLUXO_COMPANY_PREFIX` | `issuePrefix` da empresa (ex. `VUR`) |
| `FLUXO_AGENT_MANIFEST` | Caminho alternativo ao JSON do manifesto |
| `FLUXO_PAPERCLIP_DEFAULT_ADAPTER` | `cursor` (default) ou `gemini_local` — mesmo efeito que `"defaultAdapterType"` no JSON |

O script **não** envia cabeçalho `Authorization`: em `local_trusted` o servidor trata o pedido como **board implícito**.

## Projeto «Fluxo AI» e rotinas (cron + API)

Depois dos agentes, pode criar o **projeto** Paperclip com workspace no monorepo e **rotinas** (gatilhos por horário e disparo manual/API):

```bash
node scripts/paperclip-seed-fluxo-project-routines.mjs
```

- Manifesto: [`fluxo-paperclip-project-routines-seed.json`](./fluxo-paperclip-project-routines-seed.json) — títulos `[Fluxo] …` são idempotentes (reexecução ignora o que já existe).
- Variável opcional: `FLUXO_PROJECT_ROUTINES_MANIFEST` para outro ficheiro JSON.
- Requer os mesmos agentes (`fluxoAgentKey`) que o seed de agentes; se faltar algum, a rotina correspondente é omitida com aviso.

## Objetivos (goals) Fluxo AI

Objetivos hierárquicos (nível empresa + equipas) alinhados ao produto:

```bash
node scripts/paperclip-seed-fluxo-goals.mjs
```

- Manifesto: [`fluxo-paperclip-goals-seed.json`](./fluxo-paperclip-goals-seed.json) — idempotência por **título** (reexecução ignora duplicados).
- Variável opcional: `FLUXO_GOALS_MANIFEST`.
- `ownerFluxoAgentKey` é opcional; se o agente não existir, o objetivo é criado sem owner.

## Tickets (issues) Fluxo AI

Issues no projeto **Fluxo AI**, ligadas a goals e agentes por `goalKey` / `assigneeFluxoAgentKey`:

```bash
node scripts/paperclip-seed-fluxo-issues.mjs
```

- Manifesto: [`fluxo-paperclip-issues-seed.json`](./fluxo-paperclip-issues-seed.json) — idempotência por título `[Fluxo] …`.
- Variável opcional: `FLUXO_ISSUES_MANIFEST`. Os `goalKey` resolvem-se via [`fluxo-paperclip-goals-seed.json`](./fluxo-paperclip-goals-seed.json) (correr o seed de goals antes).
- Sem projeto «Fluxo AI», os tickets são criados sem `projectId` (aviso no log).

### Alinhamento: objetivos → tickets → rotinas (agentes)

1. **Objetivos** (`fluxo-paperclip-goals-seed.json`): missão da empresa, equipas (integrações, domínio caixa, UX, ops, **agentes Paperclip/runtime**) e identidade.
2. **Tickets** (`fluxo-paperclip-issues-seed.json`): trabalho acionável por `goalKey` e `assigneeFluxoAgentKey` — inclui inventário seed vs Paperclip, checklist de novo agente, adapters e smoke «test now».
3. **Rotinas** (`fluxo-paperclip-project-routines-seed.json`): heartbeats agendados + API manual; campo opcional **`goalKey`** ligado ao objetivo (correr seed de goals antes). Novas rotinas: fábrica de agentes (dias 1 e 15), hub `/fluxo-real-ia`, bootstrap BR.

Ordem recomendada de scripts na primeira vez: `paperclip-seed-fluxo-agents.mjs` → `paperclip-seed-fluxo-goals.mjs` → `paperclip-seed-fluxo-project-routines.mjs` → `paperclip-seed-fluxo-issues.mjs`.

## Depois do seed

1. Abrir **Paperclip** → empresa → cada agente → **test now** no ambiente Cursor.
2. Garantir **`agent login`** no mesmo utilizador/OS user que corre o Paperclip (ou `HOME` apontando para esse home se o serviço correr noutra conta). `CURSOR_API_KEY` só se precisar de fluxo headless opcional.
3. Para **Fluxo API** / tarefas: associar o agente `Treasury AI Copilot` (ou o que usar `fluxoAgentKey`) aos plugins `plugin-fluxo-treasury-read` e `plugin-fluxo-ai-bridge` — ver `docs/integrations/paperclip-fluxo-real-ia-agentes.md`.

## Referências

- `paperclip/FLUXO_BR_INTEGRACAO.md`
- `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md`
- `BLUEPRINT-PLATAFORMA-FLUXO-AI.md`
- `paperclip/skills/paperclip-create-agent/SKILL.md` — criação de agentes com governança (API/UI)
