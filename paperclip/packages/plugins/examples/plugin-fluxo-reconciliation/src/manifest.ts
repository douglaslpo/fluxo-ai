import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const PLUGIN_ID = "fluxoai-reconciliation";
const PLUGIN_VERSION = "0.1.0";
const DASHBOARD_SLOT = "fluxo-reconciliation-dashboard";
const DASHBOARD_EXPORT = "FluxoReconciliationDashboardWidget";

/** Chaves locais; no host viram `fluxoai-reconciliation:<name>`. */
export const TOOL_NAMES = {
  listPending: "list-pending-bank-lines",
  comboCandidates: "bank-combo-candidates",
  matchBatch: "bank-match-batch",
} as const;

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Fluxo AI — Conciliação",
  description:
    "Chama a API Fluxo AI para conciliação bancária: linhas pendentes, preview multi-linha (soma) e match atômico N→1.",
  author: "Fluxo AI Platform",
  categories: ["connector", "automation"],
  capabilities: ["http.outbound", "agent.tools.register", "ui.dashboardWidget.register"],
  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },
  instanceConfigSchema: {
    type: "object",
    properties: {
      fluxoApiBase: {
        type: "string",
        title: "URL base da API Fluxo",
        default: "http://127.0.0.1:8000",
        description: "Ex.: http://127.0.0.1:8000 (sem /v1)",
      },
      bearerToken: {
        type: "string",
        title: "Bearer (JWT Fluxo)",
        description:
          "Token de sessão Fluxo (POST /v1/auth/login). Preferir rotação; não commitar em repositório.",
        default: "",
      },
    },
  },
  tools: [
    {
      name: TOOL_NAMES.listPending,
      displayName: "Fluxo: listar linhas de extrato pendentes",
      description:
        "GET /v1/tenants/{tenantId}/bank-reconciliation-lines?status_filter=pending. Retorna linhas para conciliar.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string", description: "UUID do tenant na API Fluxo" },
          limit: {
            type: "integer",
            description: "Máximo de linhas (1–200)",
            minimum: 1,
            maximum: 200,
            default: 50,
          },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.comboCandidates,
      displayName: "Fluxo: candidatos combo (soma N linhas)",
      description:
        "POST .../match-combo-candidates — soma de 2+ linhas pendentes e candidatos no livro de caixa. Use antes do match-batch.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string", description: "UUID do tenant" },
          line_ids: {
            type: "array",
            items: { type: "string" },
            minItems: 2,
            description: "UUIDs das linhas de extrato (pendentes)",
          },
          date_window_days: { type: "integer", minimum: 0, maximum: 14, default: 0 },
          amount_tolerance: { type: "number", minimum: 0, maximum: 10, default: 0 },
          require_text_match: { type: "boolean", default: false },
          label_word_similarity_min: { type: "number", minimum: 0, maximum: 1, default: 0 },
          limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
        },
        required: ["tenantId", "line_ids"],
      },
    },
    {
      name: TOOL_NAMES.matchBatch,
      displayName: "Fluxo: conciliar lote (N→1)",
      description:
        "POST .../match-batch — transação única: todas as linhas para o mesmo cash_transaction_id se a soma bater.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string", description: "UUID do tenant" },
          line_ids: {
            type: "array",
            items: { type: "string" },
            minItems: 2,
            maxItems: 25,
            description: "2–25 UUIDs de linhas pendentes",
          },
          cash_transaction_id: { type: "string", description: "UUID do lançamento de caixa (inflow/outflow)" },
          amount_tolerance: { type: "number", minimum: 0, maximum: 10, description: "Opcional (R$)" },
        },
        required: ["tenantId", "line_ids", "cash_transaction_id"],
      },
    },
  ],
  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: DASHBOARD_SLOT,
        displayName: "Fluxo Conciliação",
        exportName: DASHBOARD_EXPORT,
      },
    ],
  },
};

export default manifest;
