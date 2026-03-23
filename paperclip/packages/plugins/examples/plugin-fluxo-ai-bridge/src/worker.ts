import { createHmac } from "node:crypto";



import { definePlugin, runWorker, type PluginContext, type ToolResult } from "@paperclipai/plugin-sdk";



const TOOL_KEY = "report-run-to-fluxo";



type BridgeConfig = {

  fluxoApiBase: string;

  callbackApiKey: string;

  hmacSecret?: string;

  /** Tentativas extras após falha (502/503/504). Default 3. */

  callbackMaxRetries?: number;

  /** Backoff exponencial base em ms. Default 250. */

  callbackRetryBaseMs?: number;

  /**

   * Se true, ao receber `heartbeat.run.queued` com `payload.fluxoAi.taskId`, envia automaticamente

   * `POST .../runs` com `status: running` (idempotência `pc-autoq:{runId}:{taskId}:running`).

   */

  autoCallbackOnQueued?: boolean;

};



const DEFAULTS: BridgeConfig = {

  fluxoApiBase: "http://127.0.0.1:8000",

  callbackApiKey: "",

  hmacSecret: "",

  callbackMaxRetries: 3,

  callbackRetryBaseMs: 250,

  autoCallbackOnQueued: false,

};



async function getConfig(ctx: PluginContext): Promise<BridgeConfig> {

  const raw = (await ctx.config.get()) as Partial<BridgeConfig>;

  return {

    ...DEFAULTS,

    ...raw,

    fluxoApiBase: (raw.fluxoApiBase ?? DEFAULTS.fluxoApiBase).replace(/\/$/, ""),

    callbackApiKey: raw.callbackApiKey ?? "",

    hmacSecret: raw.hmacSecret ?? "",

    callbackMaxRetries:

      typeof raw.callbackMaxRetries === "number"

        ? raw.callbackMaxRetries

        : DEFAULTS.callbackMaxRetries,

    callbackRetryBaseMs:

      typeof raw.callbackRetryBaseMs === "number"

        ? raw.callbackRetryBaseMs

        : DEFAULTS.callbackRetryBaseMs,

    autoCallbackOnQueued: raw.autoCallbackOnQueued === true,

  };

}



function hmacSha256Hex(secret: string, message: string): string {

  return createHmac("sha256", secret).update(message, "utf8").digest("hex");

}



function clamp(n: number, min: number, max: number): number {

  return Math.min(max, Math.max(min, n));

}



async function sleep(ms: number): Promise<void> {

  await new Promise((r) => setTimeout(r, ms));

}



type PostRunToFluxoInput = {

  taskId: string;

  status: "running" | "completed" | "failed";

  costUsd?: number;

  output?: Record<string, unknown>;

  idempotencyKey: string;

  correlationId?: string;

};



type PostRunToFluxoResult =

  | { ok: true; attempts: number; response: unknown }

  | { ok: false; status: number; text: string; attempts: number; parsed: unknown };



/**

 * POST /v1/agents/tasks/{taskId}/runs com retry em 502/503/504.

 * Exige callbackApiKey em cfg (chamador deve validar).

 */

async function postRunCallbackToFluxo(

  ctx: PluginContext,

  cfg: BridgeConfig,

  input: PostRunToFluxoInput,

): Promise<PostRunToFluxoResult> {

  const {

    taskId,

    status,

    costUsd = 0,

    output = {},

    idempotencyKey,

    correlationId = "",

  } = input;



  if (idempotencyKey.length > 200) {

    return {

      ok: false,

      status: 0,

      text: "idempotencyKey muito longo (máx. 200)",

      attempts: 0,

      parsed: null,

    };

  }

  const corrRaw = correlationId.trim();

  if (corrRaw.length > 128) {

    return {

      ok: false,

      status: 0,

      text: "correlationId muito longo (máx. 128)",

      attempts: 0,

      parsed: null,

    };

  }



  const bodyObj = {

    agent_task_id: taskId,

    status,

    output,

    cost_usd: costUsd,

  };

  const body = JSON.stringify(bodyObj);

  const url = `${cfg.fluxoApiBase}/v1/agents/tasks/${encodeURIComponent(taskId)}/runs`;



  const maxRetries = clamp(cfg.callbackMaxRetries ?? 3, 0, 8);

  const baseMs = clamp(cfg.callbackRetryBaseMs ?? 250, 50, 30_000);



  let lastStatus = 0;

  let lastText = "";

  let parsed: unknown = null;



  for (let attempt = 0; attempt <= maxRetries; attempt++) {

    const headers: Record<string, string> = {

      "Content-Type": "application/json",

      Accept: "application/json",

      "X-Fluxo-Callback-Key": cfg.callbackApiKey.trim(),

      "X-Fluxo-Idempotency-Key": idempotencyKey,

    };

    if (corrRaw) {

      headers["X-Fluxo-Correlation-Id"] = corrRaw;

    }



    const secret = cfg.hmacSecret?.trim();

    if (secret) {

      const ts = String(Math.floor(Date.now() / 1000));

      const signature = hmacSha256Hex(secret, `${ts}.${body}`);

      headers["X-Fluxo-Timestamp"] = ts;

      headers["X-Fluxo-Signature"] = signature;

    }



    const response = await ctx.http.fetch(url, {

      method: "POST",

      headers,

      body,

    });

    lastStatus = response.status;

    lastText = await response.text();

    try {

      parsed = lastText ? JSON.parse(lastText) : null;

    } catch {

      parsed = lastText;

    }



    if (response.ok) {

      return { ok: true, attempts: attempt + 1, response: parsed };

    }



    if (![502, 503, 504].includes(response.status)) {

      break;

    }

    if (attempt === maxRetries) {

      break;

    }

    await sleep(baseMs * 2 ** attempt);

  }



  return {

    ok: false,

    status: lastStatus,

    text: lastText.slice(0, 500),

    attempts: maxRetries + 1,

    parsed,

  };

}



const plugin = definePlugin({

  async setup(ctx) {

    ctx.logger.info("fluxoai-paperclip-bridge: setup");



    ctx.events.on(

      "heartbeat.run.queued" as Parameters<typeof ctx.events.on>[0],

      async (event) => {

        const p = event.payload as Record<string, unknown> | undefined;

        const fluxoAi =

          p && typeof p.fluxoAi === "object" && p.fluxoAi !== null && !Array.isArray(p.fluxoAi)

            ? (p.fluxoAi as Record<string, string>)

            : undefined;

        ctx.logger.info("fluxo-bridge: heartbeat.run.queued", {

          eventType: event.eventType,

          entityId: event.entityId,

          companyId: event.companyId,

          runId: p?.runId,

          agentId: p?.agentId,

          fluxoAi,

          hint: fluxoAi?.taskId

            ? `Use tool report-run-to-fluxo com taskId=${fluxoAi.taskId}` +

              (fluxoAi.correlationId ? ` e correlationId=${fluxoAi.correlationId}` : "")

            : undefined,

        });



        const cfg = await getConfig(ctx);

        if (!cfg.autoCallbackOnQueued || !cfg.callbackApiKey?.trim()) {

          return;

        }

        const taskId = fluxoAi?.taskId?.trim();

        const runId = typeof p?.runId === "string" ? p.runId.trim() : "";

        if (!taskId || !runId) {

          return;

        }



        const idempotencyKey = `pc-autoq:${runId}:${taskId}:running`;

        const correlationId = fluxoAi?.correlationId?.trim() ?? "";

        const output: Record<string, unknown> = {

          paperclipAutoQueued: true,

          heartbeatRunId: runId,

          agentId: typeof p?.agentId === "string" ? p.agentId : undefined,

        };



        const result = await postRunCallbackToFluxo(ctx, cfg, {

          taskId,

          status: "running",

          costUsd: 0,

          output,

          idempotencyKey,

          correlationId,

        });



        if (result.ok) {

          ctx.logger.info("fluxo-bridge: autoCallbackOnQueued OK", {

            taskId,

            runId,

            attempts: result.attempts,

          });

        } else {

          ctx.logger.warn("fluxo-bridge: autoCallbackOnQueued falhou", {

            taskId,

            runId,

            httpStatus: result.status,

            detail: result.text.slice(0, 200),

            attempts: result.attempts,

          });

        }

      },

    );



    ctx.tools.register(

      TOOL_KEY,

      {

        displayName: "Reportar run à API Fluxo",

        description:

          "Envia POST para /v1/agents/tasks/{taskId}/runs na API Fluxo AI. O evento heartbeat.run.queued inclui payload.fluxoAi (taskId, correlationId, …) após wakeup da API Fluxo. Com autoCallbackOnQueued na instância, um callback `running` é enviado automaticamente ao enfileirar.",

        parametersSchema: {

          type: "object",

          properties: {

            taskId: { type: "string", description: "UUID da agent task na API Fluxo" },

            status: {

              type: "string",

              enum: ["running", "completed", "failed"],

              description: "Status do run",

            },

            costUsd: { type: "number", description: "Custo em USD (métrica técnica)", default: 0 },

            output: { type: "object", description: "Payload JSON livre", additionalProperties: true },

            idempotencyKey: {

              type: "string",

              description:

                "Opcional. Chave X-Fluxo-Idempotency-Key (1–200 chars). Se omitido: pc:{runId}:{taskId}:{status}.",

            },

            correlationId: {

              type: "string",

              description:

                "Opcional. Header X-Fluxo-Correlation-Id (1–128 chars), ex. payload.fluxoAi.correlationId do wakeup.",

            },

          },

          required: ["taskId", "status"],

        },

      },

      async (params, runCtx): Promise<ToolResult> => {

        const p = params as Record<string, unknown>;

        const cfg = await getConfig(ctx);

        if (!cfg.callbackApiKey?.trim()) {

          return { error: "callbackApiKey não configurado no plugin (instância)." };

        }



        const taskId = typeof p.taskId === "string" ? p.taskId.trim() : "";

        const status = p.status as string;

        if (!taskId) {

          return { error: "taskId é obrigatório" };

        }

        if (!["running", "completed", "failed"].includes(status)) {

          return { error: "status inválido" };

        }



        const costUsd = typeof p.costUsd === "number" && Number.isFinite(p.costUsd) ? p.costUsd : 0;

        const output =

          p.output && typeof p.output === "object" && !Array.isArray(p.output)

            ? (p.output as Record<string, unknown>)

            : {};



        const customIdem =

          typeof p.idempotencyKey === "string" ? p.idempotencyKey.trim() : "";

        if (customIdem.length > 200) {

          return { error: "idempotencyKey muito longo (máx. 200 caracteres)" };

        }

        const idempotencyKey =

          customIdem || `pc:${runCtx.runId}:${taskId}:${status}`;



        const corrRaw =

          typeof p.correlationId === "string" ? p.correlationId.trim() : "";

        if (corrRaw.length > 128) {

          return { error: "correlationId muito longo (máx. 128 caracteres)" };

        }



        const result = await postRunCallbackToFluxo(ctx, cfg, {

          taskId,

          status: status as "running" | "completed" | "failed",

          costUsd,

          output,

          idempotencyKey,

          correlationId: corrRaw,

        });



        if (result.ok) {

          return {

            content: `Callback enviado para Fluxo (HTTP 200${result.attempts > 1 ? `, após ${result.attempts - 1} retry(s)` : ""}).`,

            data: {

              url: `${cfg.fluxoApiBase}/v1/agents/tasks/${encodeURIComponent(taskId)}/runs`,

              response: result.response,

              attempts: result.attempts,

            },

          };

        }



        return {

          error: `Fluxo API HTTP ${result.status}: ${result.text}`,

          data: {

            url: `${cfg.fluxoApiBase}/v1/agents/tasks/${encodeURIComponent(taskId)}/runs`,

            parsed: result.parsed,

            attempts: result.attempts,

          },

        };

      },

    );

  },



  async onHealth() {

    return { status: "ok", message: "fluxoai-paperclip-bridge" };

  },

});



export default plugin;

runWorker(plugin, import.meta.url);


