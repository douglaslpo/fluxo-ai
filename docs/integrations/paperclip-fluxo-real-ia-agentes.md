# Paperclip × `/fluxo-real-ia` — conhecimento para agentes e extensões

Documento para **montar e evoluir agentes** que consomem o fluxo “caixa realizado + IA” na plataforma Fluxo AI.

## Papel da página

- **Humano:** regista sessão, vê caixa, busca RAG, cria **tarefa** (`POST /v1/agents/tasks`).
- **Orquestrador (Paperclip):** recebe wakeup/dispatch, executa tools com JWT do tenant, devolve runs via callback.

## Contratos mínimos

| Campo | Valor |
|--------|--------|
| `agent_key` | `treasury-ai-copilot` |
| `task_type` | `cashflow_realized_ai_review` |
| Preset playbook | `cashflow-realized-ai` |
| Payload UI típico | `source: web-next-treasury-ai`, `variant: realized`, `playbookPresetKey` |

Detalhe canónico: [../fluxo-de-caixa/agente-treasury-ai-copilot.md](../fluxo-de-caixa/agente-treasury-ai-copilot.md).

## Plugins de referência (monorepo `paperclip/`)

1. **`plugin-fluxo-treasury-read`** — GETs para resumo, movimentos, projeção, títulos, etc., com `bearerToken` + `tenantId`.
2. **`plugin-fluxo-ai-bridge`** — tool `report-run-to-fluxo` (estados `running` / `completed` / `failed`).
3. **`plugin-fluxo-reconciliation`** — quando o fluxo incluir conciliação automática ou sugestões de match.

Evento útil: `heartbeat.run.queued` — o plugin de tesouraria pode logar dicas de sequência quando `agentKey === treasury-ai-copilot`.

## Checklist de extensão (espelho da UI)

A página `/fluxo-real-ia` inclui checklist em `localStorage` para alinhar equipas; no servidor, validar:

- [ ] Variáveis `FLUXO_PAPERCLIP_*` e callback configurados (`docs/integrations/paperclip-fluxo-callback.md`).
- [ ] JWT com acesso ao **mesmo** `tenant_id` da tarefa.
- [ ] RAG indexado na micro-área `fluxo_de_caixa` quando o cliente usar documentos.

## Multi-caixa (futuro)

Enquanto o core for **1 caixa / tenant**, agentes não devem agregar tenants diferentes numa única resposta. Se o produto introduzir etiquetas ou sub-caixas, estender:

- contrato de `payload` da tarefa (ex.: `scope: { registerId?: string }`);
- tools de leitura com filtros opcionais validados no backend.

Pesquisa de requisitos: [../research/multi-caixa-gestao-e-pesquisa.md](../research/multi-caixa-gestao-e-pesquisa.md).

## Ponte rápida no clone Paperclip

Ver também `paperclip/FLUXO_BR_INTEGRACAO.md` (ponte para estes docs no repositório principal).

## Serviço de integração (repo Fluxo)

Contratos de dispatch/callback: `services/paperclip-integration/README.md`.
