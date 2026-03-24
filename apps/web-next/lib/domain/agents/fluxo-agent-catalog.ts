/**
 * Catálogo de **personas de agente** no produto Fluxo (tesouraria, AR/AP, integrações).
 * Texto voltado ao utilizador — sem nomear o runtime externo (Paperclip).
 * Ligação com presets: `defaultPresetId` em `integration-presets.ts`.
 */
export type FluxoAgentCatalogEntry = {
  id: string;
  name: string;
  shortLabel: string;
  focus: string;
  /** Preset recomendado na página /agentes (opcional). */
  defaultPresetId?: string;
  /** Chave lógica alinhada à API quando aplicável. */
  agentKeyHint?: string;
};

export const FLUXO_AGENT_CATALOG: FluxoAgentCatalogEntry[] = [
  {
    id: "treasury-copilot-realized",
    name: "Copiloto — caixa realizado",
    shortLabel: "Movimentos confirmados",
    focus: "Mesmo fluxo que Caixa + IA: tesouraria sobre entradas e saídas já registradas.",
    defaultPresetId: "cashflow-realized-ai",
    agentKeyHint: "treasury-ai-copilot",
  },
  {
    id: "treasury-copilot-projected",
    name: "Copiloto — projeção",
    shortLabel: "Liquidez à frente",
    focus: "Cenários e vencimentos — alinhado à página Projeção + IA.",
    defaultPresetId: "cashflow-projected-ai",
    agentKeyHint: "treasury-ai-copilot",
  },
  {
    id: "receivables",
    name: "Especialista em recebíveis",
    shortLabel: "Cobrança e carteira",
    focus: "Priorização de títulos e acompanhamento de inadimplência.",
    defaultPresetId: "receivables-followup",
    agentKeyHint: "receivables-specialist",
  },
  {
    id: "payables",
    name: "Especialista em pagamentos",
    shortLabel: "Calendário e risco",
    focus: "Planeamento de saídas e alívio de pressão no caixa.",
    defaultPresetId: "payables-optimization",
    agentKeyHint: "payables-specialist",
  },
  {
    id: "liquidity",
    name: "Supervisor de liquidez",
    shortLabel: "Visão AR/AP + caixa",
    focus: "Cruza títulos abertos com saldo e horizonte de vencimentos.",
    defaultPresetId: "liquidity-forecast-review",
    agentKeyHint: "cashflow-supervisor",
  },
  {
    id: "reconciliation",
    name: "Assistência à conciliação",
    shortLabel: "Extrato × livro",
    focus: "Contexto para alinhar banco ao livro de caixa.",
    defaultPresetId: "bank-reconciliation-assist",
    agentKeyHint: "cashflow-supervisor",
  },
  {
    id: "financial-expert",
    name: "Operações financeiras",
    shortLabel: "P&L e saúde financeira",
    focus: "Leitura ampla de finanças para fundadores e PMEx.",
    defaultPresetId: "financial-operations-review",
    agentKeyHint: "financial-operations-expert",
  },
];
