/** Contratos de agentes / LLM (módulo M6). */

export type RecommendedProvider = {
  id: string;
  tenant_id: string;
  provider_key: string;
  model: string;
  is_active: boolean;
  priority: number;
  config: Record<string, unknown>;
  created_at: string;
};

export type AgentTaskResponse = {
  id: string;
  tenant_id: string;
  agent_key: string;
  task_type: string;
  status: string;
  created_at: string;
};

export type CreateAgentTaskInput = {
  tenant_id: string;
  agent_key: string;
  task_type: string;
  provider_key?: string | null;
  model?: string | null;
  micro_area?: string | null;
  retrieval_query: string;
  payload?: Record<string, unknown>;
};

export type AgentDispatchResponse = {
  task_id: string;
  tenant_id: string;
  task_status: string;
  paperclip_agent_id: string;
  paperclip_http_status: number;
  paperclip_response?: unknown;
  correlation_id: string;
};

/** Item de `GET /v1/tenants/{tenant_id}/agents/tasks`. */
export type AgentTaskListItem = {
  id: string;
  tenant_id: string;
  agent_key: string;
  task_type: string;
  status: string;
  created_at: string;
  total_runs: number;
  total_cost_usd: string;
  total_cost_brl: string;
  currency: string;
};

/** Item de `GET /v1/tenants/{tenant_id}/agents/runs`. */
export type AgentRunListItem = {
  id: string;
  tenant_id: string;
  agent_task_id: string;
  status: string;
  output: Record<string, unknown>;
  cost_usd: string;
  cost_brl: string;
  currency: string;
  created_at: string;
};

/** Resposta de `POST /v1/agents/tasks/{task_id}/runs` (callback / teste com Bearer). */
export type AgentRunCallbackResponse = {
  id: string;
  tenant_id: string;
  agent_task_id: string;
  status: string;
  output: Record<string, unknown>;
  cost_usd: string;
  cost_brl: string;
  currency: string;
  created_at: string;
};
