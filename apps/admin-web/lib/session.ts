/**
 * Mesmas chaves que `apps/web-next/lib/session.ts` para compartilhar última task entre apps no mesmo browser.
 */

const KEYS = {
  lastAgentTaskId: "fluxoai_last_agent_task_id"
} as const;

export function saveFluxoSession(partial: { lastAgentTaskId?: string }): void {
  if (typeof window === "undefined") return;
  if (partial.lastAgentTaskId !== undefined) {
    if (partial.lastAgentTaskId) {
      window.sessionStorage.setItem(KEYS.lastAgentTaskId, partial.lastAgentTaskId);
    } else {
      window.sessionStorage.removeItem(KEYS.lastAgentTaskId);
    }
  }
}

export function loadLastAgentTaskId(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(KEYS.lastAgentTaskId) ?? "";
}
