#!/usr/bin/env node
/**
 * Primeiro run feliz: Fluxo AI → cria task → dispatch Paperclip → (opcional) callback completed.
 *
 * Pré-requisitos:
 * - API Python a correr (ex.: http://127.0.0.1:8000) com Postgres aplicado
 * - Em apps/api-python/.env: FLUXO_PAPERCLIP_API_BASE_URL apontando para o Paperclip (ex.: http://127.0.0.1:3100/api)
 * - Opcional: FLUXO_PAPERCLIP_AGENT_ID e FLUXO_PAPERCLIP_AGENT_JWT se o Paperclip não for local_trusted
 * - Paperclip a correr com agente cujo UUID use no dispatch
 * - Utilizador Fluxo com membership owner ou manager num tenant (não basta só platform admin sem tenant)
 *
 * Uso (PowerShell, na raiz do repo):
 *   $env:FLUXO_RUN_EMAIL="owner@empresa.com"
 *   $env:FLUXO_RUN_PASSWORD="sua_senha"
 *   $env:FLUXO_PAPERCLIP_AGENT_ID="uuid-do-agente-paperclip"   # se não estiver na API .env
 *   node scripts/first-happy-run.mjs
 *
 * Variáveis opcionais:
 *   FLUXO_API_BASE (default http://127.0.0.1:8000)
 *   FLUXO_TENANT_ID — se omitido, usa o primeiro de GET /v1/tenants/my
 *   FLUXO_PAPERCLIP_CALLBACK_API_KEY — se definida, envia POST .../runs completed após dispatch OK
 */

const BASE = (process.env.FLUXO_API_BASE || "http://127.0.0.1:8000").replace(/\/$/, "");
const email = (process.env.FLUXO_RUN_EMAIL || "").trim();
const password = process.env.FLUXO_RUN_PASSWORD || "";
const tenantIdEnv = (process.env.FLUXO_TENANT_ID || "").trim();
const paperclipAgentId = (process.env.FLUXO_PAPERCLIP_AGENT_ID || "").trim();
const callbackKey = (process.env.FLUXO_PAPERCLIP_CALLBACK_API_KEY || "").trim();

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { _raw: text };
  }
}

async function main() {
  if (/:(3000|3001)(\/|$)/.test(BASE)) {
    console.error(
      `[first-happy-run] FLUXO_API_BASE inválida para este script: ${BASE}\n` +
      "Use a API Python (ex.: http://127.0.0.1:8000), não o frontend web/admin.",
    );
    process.exit(1);
  }
  if (!email || !password) {
    console.error(
      "[first-happy-run] Defina FLUXO_RUN_EMAIL e FLUXO_RUN_PASSWORD.\n" +
        "O utilizador tem de ser owner ou manager de um tenant (POST /v1/agents/tasks exige agents:manage).",
    );
    process.exit(1);
  }

  console.log(`[first-happy-run] API: ${BASE}`);

  const loginRes = await fetch(`${BASE}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const loginBody = await readJson(loginRes);
  if (!loginRes.ok) {
    console.error("[first-happy-run] Login falhou:", loginRes.status, loginBody);
    process.exit(1);
  }
  const accessToken = loginBody.access_token;
  if (!accessToken) {
    console.error("[first-happy-run] Resposta sem access_token:", loginBody);
    process.exit(1);
  }
  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
  console.log("[first-happy-run] Login OK.");

  let tenantId = tenantIdEnv;
  if (!tenantId) {
    const tr = await fetch(`${BASE}/v1/tenants/my`, { headers: authHeaders });
    const tenants = await readJson(tr);
    if (!tr.ok) {
      console.error("[first-happy-run] GET /v1/tenants/my falhou:", tr.status, tenants);
      process.exit(1);
    }
    if (!Array.isArray(tenants) || tenants.length === 0) {
      console.error(
        "[first-happy-run] Este utilizador não tem tenant. Crie um em POST /v1/tenants (com o mesmo login) ou use FLUXO_TENANT_ID.",
      );
      process.exit(1);
    }
    tenantId = tenants[0].id;
    console.log(`[first-happy-run] Tenant (primeiro de /my): ${tenantId}`);
  } else {
    console.log(`[first-happy-run] Tenant (env): ${tenantId}`);
  }

  const payload = {
    message: "first-happy-run (smoke)",
    source: "scripts/first-happy-run.mjs",
  };
  if (paperclipAgentId) {
    payload.paperclip = { agent_id: paperclipAgentId };
  }

  const taskBody = {
    tenant_id: tenantId,
    agent_key: "cashflow-supervisor",
    task_type: "cashflow_review",
    payload,
  };

  const taskRes = await fetch(`${BASE}/v1/agents/tasks`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(taskBody),
  });
  const taskJson = await readJson(taskRes);
  if (!taskRes.ok) {
    console.error("[first-happy-run] Criar task falhou:", taskRes.status, taskJson);
    process.exit(1);
  }
  const taskId = taskJson.id;
  console.log(`[first-happy-run] Task criada: ${taskId}`);

  const dispatchBody = paperclipAgentId ? { paperclip_agent_id: paperclipAgentId, correlationId: "first-happy-run" } : { correlationId: "first-happy-run" };

  const dispatchRes = await fetch(`${BASE}/v1/agents/tasks/${taskId}/dispatch`, {
    method: "POST",
    headers: {
      ...authHeaders,
      "Content-Type": "application/json",
      "X-Fluxo-Correlation-Id": "first-happy-run",
    },
    body: JSON.stringify(dispatchBody),
  });
  const dispatchJson = await readJson(dispatchRes);
  if (!dispatchRes.ok) {
    console.error("[first-happy-run] Dispatch Paperclip falhou:", dispatchRes.status, dispatchJson);
    process.exit(1);
  }

  console.log("[first-happy-run] Dispatch OK:", {
    paperclip_http_status: dispatchJson.paperclip_http_status,
    task_status: dispatchJson.task_status,
    correlation_id: dispatchJson.correlation_id,
    paperclip_agent_id: dispatchJson.paperclip_agent_id,
  });

  if (callbackKey) {
    const runBody = JSON.stringify({
      agent_task_id: taskId,
      status: "completed",
      output: { firstHappyRun: true, note: "callback manual do script first-happy-run" },
      cost_usd: 0,
    });
    const runRes = await fetch(`${BASE}/v1/agents/tasks/${taskId}/runs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Fluxo-Callback-Key": callbackKey,
        "X-Fluxo-Correlation-Id": dispatchJson.correlation_id || "first-happy-run",
        "X-Fluxo-Idempotency-Key": `first-happy-run:${taskId}:completed`,
      },
      body: runBody,
    });
    const runJson = await readJson(runRes);
    if (!runRes.ok) {
      console.error("[first-happy-run] Callback /runs falhou (dispatch já teve sucesso):", runRes.status, runJson);
      process.exit(1);
    }
    console.log("[first-happy-run] Callback completed OK, agent_run:", runJson.id);
  } else {
    console.log(
      "[first-happy-run] (opcional) Defina FLUXO_PAPERCLIP_CALLBACK_API_KEY para fechar o ciclo com POST .../runs completed.",
    );
  }

  console.log("[first-happy-run] Concluído com sucesso.");
}

main().catch((e) => {
  console.error("[first-happy-run]", e);
  process.exit(1);
});
