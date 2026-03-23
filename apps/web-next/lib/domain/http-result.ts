/** Resultado padronizado de chamadas HTTP à API Fluxo (todos os módulos de domínio no front). */

export type ApiError = { ok: false; status: number; message: string };
export type ApiOk<T> = { ok: true; data: T };
export type ApiResult<T> = ApiOk<T> | ApiError;

/** Extrai `detail` de respostas FastAPI (`{"detail":"..."}`) para mensagens legíveis na UI. */
export function formatApiErrorBody(text: string, maxLen = 400): string {
  const t = text.trim();
  if (!t.startsWith("{") || !t.includes("detail")) {
    return t.slice(0, maxLen) || t;
  }
  try {
    const j = JSON.parse(t) as { detail?: unknown };
    if (typeof j.detail === "string") return j.detail.slice(0, maxLen);
    if (j.detail !== undefined) return JSON.stringify(j.detail).slice(0, maxLen);
  } catch {
    /* ignore */
  }
  return t.slice(0, maxLen);
}

export function bearerHeaders(token: string, jsonBody = false): Record<string, string> {
  const h: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (jsonBody) h["Content-Type"] = "application/json";
  return h;
}

export async function parseJsonResponse<T>(res: Response): Promise<ApiResult<T>> {
  const text = await res.text();
  if (!res.ok) {
    return { ok: false, status: res.status, message: formatApiErrorBody(text) || res.statusText };
  }
  try {
    return { ok: true, data: (text ? JSON.parse(text) : null) as T };
  } catch {
    return { ok: false, status: res.status, message: "Resposta JSON inválida" };
  }
}
