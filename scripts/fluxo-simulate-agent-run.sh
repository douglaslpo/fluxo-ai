#!/usr/bin/env bash
# Simula POST /v1/agents/tasks/{id}/runs com Bearer (igual ao teste de 1 clique em /agentes).
# Uso:
#   export FLUXO_TOKEN="..."   # access_token de POST /v1/auth/login
#   ./scripts/fluxo-simulate-agent-run.sh ff2a0f8b-xxxx-xxxx-xxxx-xxxxxxxxxxxx
set -euo pipefail
API_BASE="${FLUXO_API_BASE:-http://localhost:8000}"
TASK_ID="${1:?UUID do pedido (agent_tasks.id)}"
TOKEN="${FLUXO_TOKEN:?defina FLUXO_TOKEN com o access_token da sessão}"
BODY="{\"agent_task_id\":\"${TASK_ID}\",\"status\":\"completed\",\"output\":{\"summary\":\"Teste CLI\",\"markdown\":\"## Script\\n\\nfluxo-simulate-agent-run.sh\"},\"cost_usd\":0}"
curl -sS -X POST "${API_BASE}/v1/agents/tasks/${TASK_ID}/runs" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -H "X-Fluxo-Idempotency-Key: cli-test-$(date +%s)" \
  -d "${BODY}"
echo
