/**
 * Alinha mensagens de erro à API FastAPI / JSON genérico (mesma ideia que web-next `formatApiErrorBody`).
 */

export function formatApiErrorBody(text: string, maxLen = 400): string {
  const t = text.trim();
  if (!t.startsWith("{") || !t.includes("detail")) {
    return t.slice(0, maxLen) || t;
  }
  try {
    const j = JSON.parse(t) as { detail?: unknown; error?: unknown };
    if (typeof j.detail === "string") return j.detail.slice(0, maxLen);
    if (j.detail !== undefined) return JSON.stringify(j.detail).slice(0, maxLen);
    if (typeof j.error === "string") return j.error.slice(0, maxLen);
  } catch {
    /* ignore */
  }
  return t.slice(0, maxLen);
}

/** Lê o corpo de uma Response !ok e devolve texto legível para a UI. */
export async function readApiErrorMessage(res: Response, maxLen = 400): Promise<string> {
  const raw = await res.text();
  const formatted = formatApiErrorBody(raw, maxLen);
  return formatted || res.statusText || `HTTP ${res.status}`;
}
