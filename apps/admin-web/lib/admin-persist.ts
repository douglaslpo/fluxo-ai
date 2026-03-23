/**
 * Persistência no browser (sessionStorage) — URL da API e tenant ativo.
 * O token de admin não é guardado por segurança.
 */

const KEYS = {
  apiBase: "fluxoai_admin_api_base",
  tenantId: "fluxoai_admin_tenant_id",
} as const;

export function loadAdminPersist(): { apiBase: string; tenantId: string } {
  if (typeof window === "undefined") return { apiBase: "", tenantId: "" };
  return {
    apiBase: sessionStorage.getItem(KEYS.apiBase)?.trim() ?? "",
    tenantId: sessionStorage.getItem(KEYS.tenantId)?.trim() ?? "",
  };
}

function normalizeApiBase(raw: string): string {
  return raw.trim().replace(/\/$/, "");
}

export function saveAdminApiBase(raw: string): void {
  if (typeof window === "undefined") return;
  const n = normalizeApiBase(raw);
  if (n) sessionStorage.setItem(KEYS.apiBase, n);
  else sessionStorage.removeItem(KEYS.apiBase);
}

export function saveAdminTenantId(raw: string): void {
  if (typeof window === "undefined") return;
  const n = raw.trim();
  if (n) sessionStorage.setItem(KEYS.tenantId, n);
  else sessionStorage.removeItem(KEYS.tenantId);
}
