import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const PLUGIN_ID = "fluxoai-paperclip-bridge";
const PLUGIN_VERSION = "0.1.0";
const DASHBOARD_WIDGET_SLOT_ID = "fluxo-ai-bridge-dashboard";
const DASHBOARD_WIDGET_EXPORT_NAME = "FluxoAiBridgeDashboardWidget";

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Fluxo AI Bridge",
  description:
    "Envia callbacks de execução de agente para a API Fluxo AI (task runs), com API key e HMAC opcional.",
  author: "Fluxo AI Platform",
  categories: ["connector", "automation"],
  capabilities: [
    "http.outbound",
    "agent.tools.register",
    "events.subscribe",
    "ui.dashboardWidget.register",
  ],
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
      callbackApiKey: {
        type: "string",
        title: "Callback API Key",
        description: "Mesmo valor que FLUXO_PAPERCLIP_CALLBACK_API_KEY na API Fluxo.",
        default: "",
      },
      hmacSecret: {
        type: "string",
        title: "HMAC secret (opcional)",
        description: "Se preenchido, envia X-Fluxo-Timestamp e X-Fluxo-Signature.",
        default: "",
      },
    },
  },
  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: DASHBOARD_WIDGET_SLOT_ID,
        displayName: "Fluxo AI Bridge",
        exportName: DASHBOARD_WIDGET_EXPORT_NAME,
      },
    ],
  },
};

export default manifest;
