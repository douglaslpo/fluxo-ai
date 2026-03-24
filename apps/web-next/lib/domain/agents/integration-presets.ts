/**
 * Presets alinhados a `PLAYBOOK_PRESETS` na API (`apps/api-python/app/routers/agents.py`).
 * Uso: página /agentes — escolha rápida sem memorizar códigos.
 */
export type AgentIntegrationPreset = {
  id: string;
  label: string;
  description: string;
  agentKey: string;
  taskType: string;
  retrievalQuery: string;
  microArea: string | null;
};

export const AGENT_INTEGRATION_PRESETS: AgentIntegrationPreset[] = [
  {
    id: "receivables-followup",
    label: "Acompanhamento de recebíveis",
    description: "Monitoramento de recebíveis e priorização de cobrança preventiva.",
    agentKey: "receivables-specialist",
    taskType: "receivables_followup",
    retrievalQuery: "inadimplencia e carteira de recebiveis",
    microArea: "contas_a_receber",
  },
  {
    id: "payables-optimization",
    label: "Otimização de pagamentos",
    description: "Planejamento de pagamentos para reduzir risco de caixa e custos financeiros.",
    agentKey: "payables-specialist",
    taskType: "payables_optimization",
    retrievalQuery: "compromissos e calendario de pagamentos",
    microArea: "contas_a_pagar",
  },
  {
    id: "cashflow-realized-ai",
    label: "Copiloto — caixa realizado (IA)",
    description: "Mesmo fluxo da página Caixa + IA: tesouraria sobre movimentos já confirmados.",
    agentKey: "treasury-ai-copilot",
    taskType: "cashflow_realized_ai_review",
    retrievalQuery: "movimentos caixa entradas saidas categorias conciliacao",
    microArea: "fluxo_de_caixa",
  },
  {
    id: "cashflow-projected-ai",
    label: "Copiloto — projeção (IA)",
    description: "Liquidez à frente, títulos e cenários — alinhado a /fluxo-projetado-ia.",
    agentKey: "treasury-ai-copilot",
    taskType: "cashflow_projected_ai_review",
    retrievalQuery: "projecao liquidez cenarios vencimentos caixa",
    microArea: "fluxo_de_caixa",
  },
  {
    id: "liquidity-forecast-review",
    label: "Revisão de liquidez (caixa + AR/AP)",
    description: "Cruza caixa com títulos abertos e horizonte de vencimentos.",
    agentKey: "cashflow-supervisor",
    taskType: "liquidity_forecast_review",
    retrievalQuery: "liquidez projecao contas a pagar receber caixa",
    microArea: "fluxo_de_caixa",
  },
  {
    id: "bank-reconciliation-assist",
    label: "Assistência — conciliação bancária",
    description: "Contexto para alinhar extrato com o livro de caixa.",
    agentKey: "cashflow-supervisor",
    taskType: "bank_reconciliation_assist",
    retrievalQuery: "extrato banco conciliacao lancamentos divergentes",
    microArea: "conciliacao",
  },
  {
    id: "cashflow-review",
    label: "Revisão clássica de fluxo de caixa",
    description: "Preset legado demo (supervisor de caixa).",
    agentKey: "cashflow-supervisor",
    taskType: "cashflow_review",
    retrievalQuery: "projecao de caixa e variacoes",
    microArea: "fluxo_de_caixa",
  },
  {
    id: "financial-operations-review",
    label: "Operações financeiras (expert)",
    description:
      "Análise ampla de saúde financeira, caixa, impostos e P&L — para equipas que ativaram o perfil «operações financeiras» no assistente.",
    agentKey: "financial-operations-expert",
    taskType: "financial_operations_review",
    retrievalQuery: "financeiro lucro caixa impostos bookkeeping receita despesa",
    microArea: "fluxo_de_caixa",
  },
];

export const CUSTOM_PRESET_ID = "custom";

export function findPreset(id: string): AgentIntegrationPreset | undefined {
  return AGENT_INTEGRATION_PRESETS.find((p) => p.id === id);
}
