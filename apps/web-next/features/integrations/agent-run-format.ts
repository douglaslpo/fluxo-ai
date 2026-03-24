/**
 * Extrai texto principal do JSON `output` de um agent run (formatos variados do callback).
 */
export function extractAgentRunReport(
  output: Record<string, unknown> | null | undefined,
): {
  title: string | null;
  body: string;
  rawJson: string;
} {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return {
      title: null,
      body: "— Sem texto neste resultado.",
      rawJson: "{}",
    };
  }

  const pickString = (v: unknown): string | null => {
    if (typeof v === "string" && v.trim()) return v.trim();
    return null;
  };

  const order = [
    "report",
    "markdown",
    "analysis",
    "summary",
    "message",
    "text",
    "result",
    "body",
    "content",
    "output",
  ] as const;

  let title: string | null = null;
  const t = pickString(output.title) ?? pickString(output.subject) ?? pickString(output.heading);
  if (t) title = t.slice(0, 200);

  for (const k of order) {
    const v = output[k];
    const s = pickString(v);
    if (s) return { title, body: s, rawJson: safeStringify(output) };
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = v as Record<string, unknown>;
      for (const nk of order) {
        const ns = pickString(nested[nk]);
        if (ns) return { title, body: ns, rawJson: safeStringify(output) };
      }
    }
  }

  try {
    const raw = safeStringify(output);
    if (raw.length > 2 && raw !== "{}") return { title, body: raw, rawJson: raw };
  } catch {
    /* ignore */
  }
  return { title, body: "— Sem texto legível neste resultado. Veja o JSON bruto.", rawJson: safeStringify(output) };
}

function safeStringify(obj: unknown): string {
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return "{}";
  }
}
