/**
 * Agente dedicado ao copiloto de tesouraria (caixa realizado × projetado + IA).
 * Alinhado aos playbook presets `cashflow-realized-ai` e `cashflow-projected-ai` na API.
 */
export const TREASURY_AI_COPILOT_AGENT_KEY = "treasury-ai-copilot" as const;

export const TREASURY_AI_TASK_TYPES = {
  realized: "cashflow_realized_ai_review",
  projected: "cashflow_projected_ai_review",
} as const;

export const TREASURY_AI_PLAYBOOK_PRESETS = {
  realized: "cashflow-realized-ai",
  projected: "cashflow-projected-ai",
} as const;
