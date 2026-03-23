/** UUID do agente Paperclip (build-time no Next). Complementa o campo manual no admin. */
export function envDefaultPaperclipAgentId(): string {
  const raw =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID?.trim() : undefined;
  return raw ? raw : "";
}
