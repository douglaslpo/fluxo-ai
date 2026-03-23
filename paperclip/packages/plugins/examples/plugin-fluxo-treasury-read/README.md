# plugin-fluxo-treasury-read

Plugin Paperclip para **leitura** da API Fluxo AI, alinhado ao agente semântico **`treasury-ai-copilot`** e aos `task_type`:

- `cashflow_realized_ai_review`
- `cashflow_projected_ai_review`

## Ferramentas

| Chave local | GET |
|-------------|-----|
| `treasury-financial-summary` | `/v1/tenants/{tenantId}/financial-summary` |
| `treasury-cash-transactions` | `/v1/tenants/{tenantId}/cash-transactions` |
| `treasury-cash-projection` | `/v1/tenants/{tenantId}/cash-projection` |
| `treasury-forecasts-list` | `/v1/tenants/{tenantId}/forecasts` |
| `treasury-receivables-list` | `/v1/tenants/{tenantId}/receivables` |
| `treasury-payables-list` | `/v1/tenants/{tenantId}/payables` |

No host Paperclip as chaves são prefixadas com `fluxoai-treasury-read:`.

## Instância

```json
{
  "fluxoApiBase": "http://127.0.0.1:8000",
  "bearerToken": "<JWT do POST /v1/auth/login com acesso ao tenant>"
}
```

**Segurança:** rotacione o JWT; não commitar tokens. O `tenantId` em cada tool deve ser o mesmo de `payload.fluxoAi.tenantId` quando o wakeup vier da API Fluxo.

## Evento `heartbeat.run.queued`

Se `payload.fluxoAi.agentKey === "treasury-ai-copilot"`, o worker registra log com dica de ordem de tools conforme `taskType`.

## Callback de run

Use em conjunto o pacote **`plugin-fluxo-ai-bridge`** (tool `report-run-to-fluxo`) para `POST /v1/agents/tasks/{taskId}/runs`.

## Documentação

- `docs/integrations/paperclip-fluxo-read-apis.md`
- `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md`

## Build

```bash
pnpm --filter @paperclipai/plugin-fluxo-treasury-read build
```
