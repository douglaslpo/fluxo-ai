/**
 * Preferências locais (apenas neste navegador) para integrar a UI Paperclip com a API Fluxo AI
 * (endpoints `/v1/admin/*`, cabeçalho `Authorization: Bearer`). Não são enviadas ao servidor Paperclip.
 *
 * Plugins que correm no worker continuam a usar as chaves `bearerToken` / `fluxoApiBase` nas
 * definições de cada plugin na instância.
 */

const FLUXO_API_BASE_KEY = "paperclip:fluxo-api-base";
const FLUXO_ADMIN_BEARER_KEY = "paperclip:fluxo-admin-bearer";

const DEFAULT_API_BASE = "http://127.0.0.1:8000";

function safeGet(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore quota / private mode */
  }
}

function safeRemove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function viteDefaultApiBase(): string {
  const v = import.meta.env.VITE_FLUXO_API_BASE;
  if (typeof v === "string" && v.trim()) return v.trim().replace(/\/$/, "");
  return DEFAULT_API_BASE;
}

/** Base da API Fluxo (sem `/v1` no final). */
export function readFluxoApiBase(): string {
  const stored = safeGet(FLUXO_API_BASE_KEY);
  if (stored?.trim()) return stored.trim().replace(/\/$/, "");
  return viteDefaultApiBase();
}

export function writeFluxoApiBase(url: string) {
  const t = url.trim().replace(/\/$/, "");
  if (!t) safeRemove(FLUXO_API_BASE_KEY);
  else safeSet(FLUXO_API_BASE_KEY, t);
}

/** Token Bearer de plataforma (admin) para `Authorization: Bearer …` na API Fluxo. */
export function readFluxoAdminBearer(): string | null {
  const t = safeGet(FLUXO_ADMIN_BEARER_KEY);
  if (!t?.trim()) return null;
  return t.trim();
}

export function writeFluxoAdminBearer(token: string) {
  const t = token.trim();
  if (!t) safeRemove(FLUXO_ADMIN_BEARER_KEY);
  else safeSet(FLUXO_ADMIN_BEARER_KEY, t);
}

export function clearFluxoAdminBearer() {
  safeRemove(FLUXO_ADMIN_BEARER_KEY);
}
