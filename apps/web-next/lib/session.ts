/**
 * Persistência leve no browser para fluxos multi-página (login / tenant / API base).
 * Só usar em Client Components.
 */

const KEYS = {
  token: "fluxoai_access_token",
  tenantId: "fluxoai_tenant_id",
  apiBase: "fluxoai_api_base",
  lastAgentTaskId: "fluxoai_last_agent_task_id",
  /** Sobrescreve FLUXO_PAPERCLIP_AGENT_ID no dispatch (opcional). */
  paperclipAgentId: "fluxoai_paperclip_agent_id",
} as const;

/** URL da interface Paperclip (Vite local 5173) — persiste entre visitas. */
const PAPERCLIP_UI_KEY = "fluxoai_paperclip_ui_url";

const DEFAULT_PAPERCLIP_UI = "http://localhost:5173";

function envPaperclipUiUrl(): string {
  const raw = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL?.trim() : "";
  return raw ? normalizeApiBase(raw) : DEFAULT_PAPERCLIP_UI;
}

/**
 * UUID do agente Paperclip para o dispatch (opcional no browser).
 * Complementa `FLUXO_PAPERCLIP_AGENT_ID` na API — útil em dev sem editar o `.env` do Python.
 */
export function envDefaultPaperclipAgentId(): string {
  const raw =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID?.trim() : undefined;
  return raw ? raw : "";
}

function readStoredPaperclipUiUrl(): string {
  if (typeof window === "undefined") return envPaperclipUiUrl();
  const stored = window.localStorage.getItem(PAPERCLIP_UI_KEY)?.trim();
  return stored ? normalizeApiBase(stored) : envPaperclipUiUrl();
}

function writeStoredPaperclipUiUrl(url: string) {
  if (typeof window === "undefined") return;
  const n = normalizeApiBase(url);
  if (!n || n === envPaperclipUiUrl()) {
    window.localStorage.removeItem(PAPERCLIP_UI_KEY);
    return;
  }
  window.localStorage.setItem(PAPERCLIP_UI_KEY, n);
}

export function normalizeApiBase(raw: string): string {
  return raw.trim().replace(/\/$/, "");
}

export function saveFluxoSession(partial: {
  token?: string;
  tenantId?: string;
  apiBase?: string;
  lastAgentTaskId?: string;
  paperclipAgentId?: string;
  /** URL base do Paperclip (ex.: http://localhost:5173). Gravada em localStorage. */
  paperclipUiUrl?: string;
}): void {
  if (typeof window === "undefined") return;
  if (partial.token !== undefined) {
    if (partial.token) window.sessionStorage.setItem(KEYS.token, partial.token);
    else window.sessionStorage.removeItem(KEYS.token);
  }
  if (partial.tenantId !== undefined) {
    if (partial.tenantId) window.sessionStorage.setItem(KEYS.tenantId, partial.tenantId);
    else window.sessionStorage.removeItem(KEYS.tenantId);
  }
  if (partial.apiBase !== undefined) {
    window.sessionStorage.setItem(KEYS.apiBase, normalizeApiBase(partial.apiBase) || "http://localhost:8000");
  }
  if (partial.lastAgentTaskId !== undefined) {
    if (partial.lastAgentTaskId) {
      window.sessionStorage.setItem(KEYS.lastAgentTaskId, partial.lastAgentTaskId);
    } else {
      window.sessionStorage.removeItem(KEYS.lastAgentTaskId);
    }
  }
  if (partial.paperclipAgentId !== undefined) {
    if (partial.paperclipAgentId.trim()) {
      window.sessionStorage.setItem(KEYS.paperclipAgentId, partial.paperclipAgentId.trim());
    } else {
      window.sessionStorage.removeItem(KEYS.paperclipAgentId);
    }
  }
}

export function loadFluxoSession(): {
  token: string;
  tenantId: string;
  apiBase: string;
  lastAgentTaskId: string;
  paperclipAgentId: string;
  paperclipUiUrl: string;
} {
  if (typeof window === "undefined") {
    return {
      token: "",
      tenantId: "",
      apiBase: "http://localhost:8000",
      lastAgentTaskId: "",
      paperclipAgentId: "",
      paperclipUiUrl: envPaperclipUiUrl(),
    };
  }
  return {
    token: window.sessionStorage.getItem(KEYS.token) ?? "",
    tenantId: window.sessionStorage.getItem(KEYS.tenantId) ?? "",
    apiBase: normalizeApiBase(window.sessionStorage.getItem(KEYS.apiBase) ?? "http://localhost:8000"),
    lastAgentTaskId: window.sessionStorage.getItem(KEYS.lastAgentTaskId) ?? "",
    paperclipAgentId: window.sessionStorage.getItem(KEYS.paperclipAgentId) ?? "",
    paperclipUiUrl: readStoredPaperclipUiUrl(),
  };
}
