/**
 * URLs da stack local (dev) — alinhar com apps/admin-web/lib/local-stack.ts e .env.local.
 */

export function normalizeStackBase(raw: string | undefined, fallback: string): string {
  const t = raw?.trim().replace(/\/$/, "");
  return t || fallback;
}

export type StackQuickLink = { href: string; label: string; hint: string };

/** Base da API usada nos links /health e /docs. */
export function buildWebNextStackLinks(apiBase: string): StackQuickLink[] {
  const admin = normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_ADMIN_URL, "http://localhost:3001");
  const paperclip = normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL, "http://localhost:3100");
  const api = normalizeStackBase(apiBase, "http://localhost:8000");
  const envWeb = normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_WEB_URL, "");
  const origin =
    typeof window !== "undefined"
      ? window.location.origin.replace(/\/$/, "")
      : normalizeStackBase(envWeb, "http://localhost:3000");

  return [
    { href: admin, label: "Admin global", hint: "Operação da plataforma" },
    { href: paperclip, label: "Orquestração", hint: "Consola técnica de agentes" },
    { href: `${api}/health`, label: "API health", hint: "FastAPI" },
    { href: `${api}/docs`, label: "OpenAPI", hint: "Documentação interativa" },
    { href: `${origin}/agentes`, label: "Assistente integrações", hint: "Pedidos e histórico de agentes" },
  ];
}
