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
