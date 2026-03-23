# Agente `treasury-ai-copilot` — caixa realizado e projetado com IA

Persona técnica usada no **handoff** após `POST /v1/agents/tasks` na plataforma Fluxo AI. Não é uma linha em banco obrigatória: é um **`agent_key` semântico** para orquestradores (Paperclip, workers) mapearem instruções, tools e playbooks.

## Contratos

| Campo | Caixa realizado + IA | Fluxo projetado + IA |
|--------|----------------------|----------------------|
| `agent_key` | `treasury-ai-copilot` | `treasury-ai-copilot` |
| `task_type` | `cashflow_realized_ai_review` | `cashflow_projected_ai_review` |
| Preset playbook (`GET /v1/playbook-presets`) | `cashflow-realized-ai` | `cashflow-projected-ai` |
| `micro_area` sugerida (RAG) | `fluxo_de_caixa` | `fluxo_de_caixa` |

## Payload sugerido (UI)

A tela `web-next` envia, além do retrieval padrão da API:

```json
{
  "source": "web-next-treasury-ai",
  "variant": "realized | projected",
  "playbookPresetKey": "cashflow-realized-ai | cashflow-projected-ai",
  "note": "...",
  "clientInsightsSnapshot": ["…linhas derivadas do resumo + movimentos…"],
  "ragChunksCount": 0
}
```

Na UI leiga (`/fluxo-real-ia`), o painel também chama **`POST /v1/agents/tasks/{id}/dispatch`** após criar a tarefa (se o utilizador mantiver a opção ativa), usando `FLUXO_PAPERCLIP_AGENT_ID` ou `paperclip_agent_id` no body / sessão do navegador (`fluxoai_paperclip_agent_id`).

## APIs sugeridas nos presets (`PLAYBOOK_PRESET_PAYLOAD_EXTRAS`)

- **Realizado:** `cash-transactions`, `financial-summary`, `receivables`, `payables`, `bank-reconciliation-lines`.
- **Projetado:** `cash-projection`, `financial-summary`, `forecasts` (GET/POST), `receivables`, `payables`.

Substituir `{tenantId}` pelo UUID do tenant na implementação do plugin/cliente.

## Princípios de produto

1. **Isolamento por tenant** — nunca misturar documentos ou números de empresas distintas.
2. **IA como copiloto** — saídas passíveis de auditoria; decisões sensíveis com revisão humana.
3. **Transparência de fontes** — citar endpoints e trechos RAG usados na análise quando o executor suportar.

## Paperclip (próximo passo operacional)

1. Instalar **`plugin-fluxo-treasury-read`** no servidor Paperclip e configurar `fluxoApiBase` + `bearerToken` (JWT com permissão no tenant).
2. Garantir **`plugin-fluxo-ai-bridge`** para a tool **`report-run-to-fluxo`** (callbacks `running` / `completed` / `failed`).
3. Associar as tools ao agente que recebe o wakeup da API Fluxo; em cada chamada usar `tenantId` = `payload.fluxoAi.tenantId`.
4. No `heartbeat.run.queued`, se `agentKey` for `treasury-ai-copilot`, o plugin de tesouraria registra log com dica de sequência de tools conforme `taskType`.

Detalhes: `paperclip/packages/plugins/examples/plugin-fluxo-treasury-read/README.md`.

## Referências

- Presets: `apps/api-python/app/routers/agents.py` (`PLAYBOOK_PRESETS`, `PLAYBOOK_PRESET_PAYLOAD_EXTRAS`).
- UI: `apps/web-next/app/fluxo-real-ia`, `apps/web-next/app/fluxo-projetado-ia`, `features/treasury-ai/*` (hub de extensões: `FluxoRealIaExtensionsHub.tsx`).
- Leitura APIs Paperclip: `docs/integrations/paperclip-fluxo-read-apis.md`.
- Extensões / agentes na rota realizado: `docs/integrations/paperclip-fluxo-real-ia-agentes.md`.
- Skill de agente (Cursor): `.agents/skills/treasury-ai-copilot-fluxo/SKILL.md`.
- Skill do hub: `.agents/skills/fluxo-real-ia-hub/SKILL.md`.
