import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type {
  AgentDispatchResponse,
  AgentRunCallbackResponse,
  AgentRunListItem,
  AgentTaskListItem,
  AgentTaskResponse,
  CreateAgentTaskInput,
  RecommendedProvider,
} from "./types";

export async function getRecommendedLlmProvider(
  apiBase: string,
  tenantId: string,
  token: string,
): Promise<ApiResult<RecommendedProvider>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/llm-providers/recommended`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<RecommendedProvider>(res);
}

export async function createAgentTask(
  apiBase: string,
  token: string,
  body: CreateAgentTaskInput,
): Promise<ApiResult<AgentTaskResponse>> {
  const res = await fetch(`${apiBase}/v1/agents/tasks`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<AgentTaskResponse>(res);
}

function newCorrelationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `corr-${Date.now()}`;
}

/**
 * Dispara wakeup no Paperclip para a tarefa já criada.
 * O servidor usa `FLUXO_PAPERCLIP_AGENT_ID` se `paperclipAgentId` não for enviado.
 */
export async function dispatchAgentTask(
  apiBase: string,
  token: string,
  taskId: string,
  options?: { paperclipAgentId?: string; correlationId?: string },
): Promise<ApiResult<AgentDispatchResponse>> {
  const correlationId = options?.correlationId ?? newCorrelationId();
  const body: Record<string, string> = {};
  if (options?.paperclipAgentId?.trim()) {
    body.paperclip_agent_id = options.paperclipAgentId.trim();
  }
  const res = await fetch(`${apiBase}/v1/agents/tasks/${encodeURIComponent(taskId)}/dispatch`, {
    method: "POST",
    headers: {
      ...bearerHeaders(token, true),
      "X-Fluxo-Correlation-Id": correlationId,
    },
    body: JSON.stringify(body),
  });
  return parseJsonResponse<AgentDispatchResponse>(res);
}

export async function listAgentTasks(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { limit?: number; statusFilter?: string },
): Promise<ApiResult<AgentTaskListItem[]>> {
  const limit = options?.limit ?? 8;
  const params = new URLSearchParams({ limit: String(limit) });
  if (options?.statusFilter) params.set("status_filter", options.statusFilter);
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/agents/tasks?${params}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<AgentTaskListItem[]>(res);
}

export async function listAgentRuns(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { limit?: number; statusFilter?: string },
): Promise<ApiResult<AgentRunListItem[]>> {
  const limit = options?.limit ?? 6;
  const params = new URLSearchParams({ limit: String(limit) });
  if (options?.statusFilter) params.set("status_filter", options.statusFilter);
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/agents/runs?${params}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<AgentRunListItem[]>(res);
}

export type PostAgentRunBody = {
  agent_task_id: string;
  status: "running" | "completed" | "failed";
  output: Record<string, unknown>;
  cost_usd?: number;
};

/**
 * Grava um run como o callback faria — usa Bearer do utilizador (testes manuais na UI).
 * O `task_id` na URL deve ser igual a `body.agent_task_id`.
 */
export async function postAgentRunWithUserToken(
  apiBase: string,
  token: string,
  taskId: string,
  body: PostAgentRunBody,
): Promise<ApiResult<AgentRunCallbackResponse>> {
  const idem = `web-test-${taskId}-${Date.now()}`;
  const res = await fetch(`${apiBase}/v1/agents/tasks/${encodeURIComponent(taskId)}/runs`, {
    method: "POST",
    headers: {
      ...bearerHeaders(token, true),
      "X-Fluxo-Idempotency-Key": idem,
    },
    body: JSON.stringify(body),
  });
  return parseJsonResponse<AgentRunCallbackResponse>(res);
}
