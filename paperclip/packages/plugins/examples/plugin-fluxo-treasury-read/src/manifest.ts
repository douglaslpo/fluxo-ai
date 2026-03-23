import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const PLUGIN_ID = "fluxoai-treasury-read";
const PLUGIN_VERSION = "0.1.0";
const DASHBOARD_SLOT = "fluxo-treasury-read-dashboard";
const DASHBOARD_EXPORT = "FluxoTreasuryReadDashboardWidget";

/** Chaves locais; no host viram `fluxoai-treasury-read:<name>`. */
export const TOOL_NAMES = {
  financialSummary: "treasury-financial-summary",
  cashTransactions: "treasury-cash-transactions",
  cashProjection: "treasury-cash-projection",
  forecastsList: "treasury-forecasts-list",
  receivablesList: "treasury-receivables-list",
  payablesList: "treasury-payables-list",
} as const;

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Fluxo AI — Tesouraria (leitura)",
  description:
    "Consulta API Fluxo AI para o agente treasury-ai-copilot: resumo financeiro, lançamentos de caixa, projeção, cenários, AR/AP. Exige Bearer JWT na instância.",
  author: "Fluxo AI Platform",
  categories: ["connector", "automation"],
  capabilities: ["http.outbound", "agent.tools.register", "events.subscribe", "ui.dashboardWidget.register"],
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
          "Token de sessão Fluxo (POST /v1/auth/login). Alinhar ao usuário com permissão no tenant. Rotacionar quando expirar.",
        default: "",
      },
    },
  },
  tools: [
    {
      name: TOOL_NAMES.financialSummary,
      displayName: "Fluxo: resumo financeiro",
      description: "GET /v1/tenants/{tenantId}/financial-summary — totais de caixa e agregados úteis ao copiloto.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string", description: "UUID do tenant (use payload.fluxoAi.tenantId no wakeup)" },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.cashTransactions,
      displayName: "Fluxo: lançamentos de caixa",
      description:
        "GET /v1/tenants/{tenantId}/cash-transactions — movimentos realizados (ordem decrescente por data).",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
          from_date: { type: "string", description: "ISO 8601 opcional" },
          to_date: { type: "string", description: "ISO 8601 opcional" },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.cashProjection,
      displayName: "Fluxo: projeção de caixa",
      description: "GET /v1/tenants/{tenantId}/cash-projection?horizon_days= — saldo projetado + vencimentos.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string" },
          horizon_days: { type: "integer", minimum: 1, maximum: 365, default: 30 },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.forecastsList,
      displayName: "Fluxo: cenários salvos (forecasts)",
      description: "GET /v1/tenants/{tenantId}/forecasts — lista de cenários persistidos.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 100, default: 30 },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.receivablesList,
      displayName: "Fluxo: contas a receber",
      description: "GET /v1/tenants/{tenantId}/receivables — títulos; opcional status_filter open|settled|cancelled.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string" },
          status_filter: { type: "string", enum: ["open", "settled", "cancelled"] },
          limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        },
        required: ["tenantId"],
      },
    },
    {
      name: TOOL_NAMES.payablesList,
      displayName: "Fluxo: contas a pagar",
      description: "GET /v1/tenants/{tenantId}/payables — títulos; opcional status_filter open|settled|cancelled.",
      parametersSchema: {
        type: "object",
        properties: {
          tenantId: { type: "string" },
          status_filter: { type: "string", enum: ["open", "settled", "cancelled"] },
          limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        },
        required: ["tenantId"],
      },
    },
  ],
  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: DASHBOARD_SLOT,
        displayName: "Fluxo Tesouraria (leitura)",
        exportName: DASHBOARD_EXPORT,
      },
    ],
  },
};

export default manifest;
