import { definePlugin, runWorker, type PluginContext, type ToolResult } from "@paperclipai/plugin-sdk";

import { TOOL_NAMES } from "./manifest.js";

type ReconConfig = {
  fluxoApiBase: string;
  bearerToken: string;
};

const DEFAULTS: ReconConfig = {
  fluxoApiBase: "http://127.0.0.1:8000",
  bearerToken: "",
};

async function getConfig(ctx: PluginContext): Promise<ReconConfig> {
  const raw = (await ctx.config.get()) as Partial<ReconConfig>;
  return {
    fluxoApiBase: (raw.fluxoApiBase ?? DEFAULTS.fluxoApiBase).replace(/\/$/, ""),
    bearerToken: (raw.bearerToken ?? "").trim(),
  };
}

function requireBearer(cfg: ReconConfig): ToolResult | null {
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
  cfg: ReconConfig,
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

const plugin = definePlugin({
  async setup(ctx) {
    ctx.logger.info("fluxoai-reconciliation: setup");

    ctx.tools.register(
      TOOL_NAMES.listPending,
      {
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
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;

        const limit =
          typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.min(200, Math.max(1, Math.floor(p.limit)))
            : 50;

        const path = `/v1/tenants/${encodeURIComponent(tid)}/bank-reconciliation-lines?status_filter=pending&limit=${limit}`;
        const r = await fluxoJson(ctx, cfg, path);
        if (r.error) return r;
        const rows = Array.isArray(r.data) ? r.data : [];
        return {
          content: `${rows.length} linha(s) pendente(s) listada(s).`,
          data: r.data,
        };
      },
    );

    ctx.tools.register(
      TOOL_NAMES.comboCandidates,
      {
        displayName: "Fluxo: candidatos combo (soma N linhas)",
        description:
          "POST .../match-combo-candidates — soma de 2+ linhas pendentes e candidatos no livro de caixa.",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string" },
            line_ids: { type: "array", items: { type: "string" }, minItems: 2 },
            date_window_days: { type: "integer", minimum: 0, maximum: 14, default: 0 },
            amount_tolerance: { type: "number", minimum: 0, maximum: 10, default: 0 },
            require_text_match: { type: "boolean", default: false },
            label_word_similarity_min: { type: "number", minimum: 0, maximum: 1, default: 0 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
          },
          required: ["tenantId", "line_ids"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;

        const lineIds = Array.isArray(p.line_ids) ? p.line_ids.filter((x) => typeof x === "string") : [];
        if (lineIds.length < 2) {
          return { error: "line_ids deve ter pelo menos 2 UUIDs" };
        }

        const body = {
          line_ids: lineIds,
          date_window_days:
            typeof p.date_window_days === "number" && Number.isFinite(p.date_window_days)
              ? p.date_window_days
              : 0,
          amount_tolerance:
            typeof p.amount_tolerance === "number" && Number.isFinite(p.amount_tolerance)
              ? p.amount_tolerance
              : 0,
          require_text_match: p.require_text_match === true,
          label_word_similarity_min:
            typeof p.label_word_similarity_min === "number" && Number.isFinite(p.label_word_similarity_min)
              ? p.label_word_similarity_min
              : 0,
          limit: typeof p.limit === "number" && Number.isFinite(p.limit) ? p.limit : 25,
        };

        const path = `/v1/tenants/${encodeURIComponent(tid)}/bank-reconciliation-lines/match-combo-candidates`;
        return fluxoJson(ctx, cfg, path, { method: "POST", body });
      },
    );

    ctx.tools.register(
      TOOL_NAMES.matchBatch,
      {
        displayName: "Fluxo: conciliar lote (N→1)",
        description:
          "POST .../match-batch — transação única: todas as linhas para o mesmo cash_transaction_id.",
        parametersSchema: {
          type: "object",
          properties: {
            tenantId: { type: "string" },
            line_ids: {
              type: "array",
              items: { type: "string" },
              minItems: 2,
              maxItems: 25,
            },
            cash_transaction_id: { type: "string" },
            amount_tolerance: { type: "number", minimum: 0, maximum: 10 },
          },
          required: ["tenantId", "line_ids", "cash_transaction_id"],
        },
      },
      async (params): Promise<ToolResult> => {
        const p = params as Record<string, unknown>;
        const cfg = await getConfig(ctx);
        const tid = asStr(p.tenantId, "tenantId");
        if (typeof tid !== "string") return tid;

        const cashId = asStr(p.cash_transaction_id, "cash_transaction_id");
        if (typeof cashId !== "string") return cashId;

        const lineIds = Array.isArray(p.line_ids) ? p.line_ids.filter((x) => typeof x === "string") : [];
        if (lineIds.length < 2 || lineIds.length > 25) {
          return { error: "line_ids deve ter entre 2 e 25 UUIDs" };
        }

        const body: Record<string, unknown> = {
          line_ids: lineIds,
          cash_transaction_id: cashId,
        };
        if (typeof p.amount_tolerance === "number" && Number.isFinite(p.amount_tolerance) && p.amount_tolerance > 0) {
          body.amount_tolerance = p.amount_tolerance;
        }

        const path = `/v1/tenants/${encodeURIComponent(tid)}/bank-reconciliation-lines/match-batch`;
        const r = await fluxoJson(ctx, cfg, path, { method: "POST", body });
        if (r.error) return r;
        const updated = Array.isArray(r.data) ? r.data : [];
        return {
          content: `Match em lote: ${updated.length} linha(s) atualizada(s).`,
          data: r.data,
        };
      },
    );
  },

  async onHealth() {
    return { status: "ok", message: "fluxoai-reconciliation" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
