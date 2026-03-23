import { definePlugin, runWorker, type PluginContext, type ToolResult } from "@paperclipai/plugin-sdk";

import { TOOL_NAMES } from "./manifest.js";

type TreasuryConfig = {
  fluxoApiBase: string;
  bearerToken: string;
};

const DEFAULTS: TreasuryConfig = {
  fluxoApiBase: "http://127.0.0.1:8000",
  bearerToken: "",
};

async function getConfig(ctx: PluginContext): Promise<TreasuryConfig> {
  const raw = (await ctx.config.get()) as Partial<TreasuryConfig>;
  return {
    fluxoApiBase: (raw.fluxoApiBase ?? DEFAULTS.fluxoApiBase).replace(/\/$/, ""),
    bearerToken: (raw.bearerToken ?? "").trim(),
  };
}

function requireBearer(cfg: TreasuryConfig): ToolResult | null {
  if (!cfg.bearerToken) {
    return { error: "bearerToken não configurado na instância do plugin (JWT Fluxo)." };
  }
  return null;
}

function asStr(v: unknown, field: string): string | ToolResult {
  if (typeof v !== "string" || !v.trim()) {
    return { error: `${field} é obrigatório (string UUID)` };
  }
  return v.trim();
}

async function fluxoJson(
  ctx: PluginContext,
  cfg: TreasuryConfig,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ToolResult> {
  const errBearer = requireBearer(cfg);
  if (errBearer) return errBearer;

  const url = `${cfg.fluxoApiBase}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${cfg.bearerToken}`,
  };
  let body: string | undefined;
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.body);
  }

  const response = await ctx.http.fetch(url, {
    method: init.method ?? "GET",
    headers,
    body,
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!response.ok) {
    return {
      error: `Fluxo API HTTP ${response.status}`,
      data: { url, detail: typeof parsed === "string" ? parsed.slice(0, 800) : parsed },
    };
  }

  return {
    content: `OK HTTP ${response.status} — ${url}`,
    data: parsed,
  };
}

function treasuryCopilotHint(taskType: string | undefined): string | undefined {
  if (taskType === "cashflow_realized_ai_review") {
    return (
      "Copiloto caixa realizado: use treasury-financial-summary, treasury-cash-transactions; opcional receivables/payables abertos. " +
      "Conclua com report-run-to-fluxo (plugin fluxo-ai-bridge) quando aplicável."
    );
  }
  if (taskType === "cashflow_projected_ai_review") {
    return (
      "Copiloto projeção: use treasury-cash-projection, treasury-forecasts-list, treasury-financial-summary; " +
      "cruzar com receivables/payables. Conclua com report-run-to-fluxo."
    );
  }
  return undefined;
}

const plugin = definePlugin({
  async setup(ctx) {
    ctx.logger.info("fluxoai-treasury-read: setup");

    ctx.events.on("heartbeat.run.queued" as Parameters<typeof ctx.events.on>[0], async (event) => {
      const p = event.payload as Record<string, unknown> | undefined;
      const fluxoAi =
        p && typeof p.fluxoAi === "object" && p.fluxoAi !== null && !Array.isArray(p.fluxoAi)
          ? (p.fluxoAi as Record<string, string>)
          : undefined;
      const agentKey = fluxoAi?.agentKey?.trim();
      const taskType = fluxoAi?.taskType?.trim();
      const tenantId = fluxoAi?.tenantId?.trim();

      if (agentKey !== "treasury-ai-copilot") {
        return;
      }

      const hint = treasuryCopilotHint(taskType);
      ctx.logger.info("fluxo-treasury-read: treasury-ai-copilot wakeup", {
        runId: p?.runId,
        taskId: fluxoAi?.taskId,
        taskType,
        tenantId,
        hint,
      });
    });

    ctx.tools.register(
      TOOL_NAMES.financialSummary,
      {
        displayName: "Fluxo: resumo financeiro",
        description: "GET /v1/tenants/{tenantId}/financial-summary",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string", description: "UUID do tenant na API Fluxo" },
          },
          required: ["tenantId"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const path = `/v1/tenants/${encodeURIComponent(tid)}/financial-summary`;
        return fluxoJson(ctx, cfg, path);
      },
    );

    ctx.tools.register(
      TOOL_NAMES.cashTransactions,
      {
        displayName: "Fluxo: lançamentos de caixa",
        description: "GET /v1/tenants/{tenantId}/cash-transactions",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string" },
            limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
            from_date: { type: "string" },
            to_date: { type: "string" },
          },
          required: ["tenantId"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const limit =
          typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.min(200, Math.max(1, Math.floor(p.limit)))
            : 50;
        const q = new URLSearchParams();
        q.set("limit", String(limit));
        if (typeof p.from_date === "string" && p.from_date.trim()) q.set("from_date", p.from_date.trim());
        if (typeof p.to_date === "string" && p.to_date.trim()) q.set("to_date", p.to_date.trim());
        const path = `/v1/tenants/${encodeURIComponent(tid)}/cash-transactions?${q.toString()}`;
        return fluxoJson(ctx, cfg, path);
      },
    );

    ctx.tools.register(
      TOOL_NAMES.cashProjection,
      {
        displayName: "Fluxo: projeção de caixa",
        description: "GET /v1/tenants/{tenantId}/cash-projection",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string" },
            horizon_days: { type: "integer", minimum: 1, maximum: 365, default: 30 },
          },
          required: ["tenantId"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const horizon =
          typeof p.horizon_days === "number" && Number.isFinite(p.horizon_days)
            ? Math.min(365, Math.max(1, Math.floor(p.horizon_days)))
            : 30;
        const path = `/v1/tenants/${encodeURIComponent(tid)}/cash-projection?horizon_days=${horizon}`;
        return fluxoJson(ctx, cfg, path);
      },
    );

    ctx.tools.register(
      TOOL_NAMES.forecastsList,
      {
        displayName: "Fluxo: cenários salvos",
        description: "GET /v1/tenants/{tenantId}/forecasts",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string" },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 30 },
          },
          required: ["tenantId"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const limit =
          typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.min(100, Math.max(1, Math.floor(p.limit)))
            : 30;
        const path = `/v1/tenants/${encodeURIComponent(tid)}/forecasts?limit=${limit}`;
        return fluxoJson(ctx, cfg, path);
      },
    );

    ctx.tools.register(
      TOOL_NAMES.receivablesList,
      {
        displayName: "Fluxo: contas a receber",
        description: "GET /v1/tenants/{tenantId}/receivables",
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
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const limit =
          typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.min(200, Math.max(1, Math.floor(p.limit)))
            : 50;
        const q = new URLSearchParams();
        q.set("limit", String(limit));
        if (typeof p.status_filter === "string" && ["open", "settled", "cancelled"].includes(p.status_filter)) {
          q.set("status_filter", p.status_filter);
        }
        const path = `/v1/tenants/${encodeURIComponent(tid)}/receivables?${q.toString()}`;
        return fluxoJson(ctx, cfg, path);
      },
    );

    ctx.tools.register(
      TOOL_NAMES.payablesList,
      {
        displayName: "Fluxo: contas a pagar",
        description: "GET /v1/tenants/{tenantId}/payables",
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
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;
        const limit =
          typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.min(200, Math.max(1, Math.floor(p.limit)))
            : 50;
        const q = new URLSearchParams();
        q.set("limit", String(limit));
        if (typeof p.status_filter === "string" && ["open", "settled", "cancelled"].includes(p.status_filter)) {
          q.set("status_filter", p.status_filter);
        }
        const path = `/v1/tenants/${encodeURIComponent(tid)}/payables?${q.toString()}`;
        return fluxoJson(ctx, cfg, path);
      },
    );
  },

  async onHealth() {
    return { status: "ok", message: "fluxoai-treasury-read" };
  },
});

export default plugin;

runWorker(plugin, import.meta.url);
