/**
 * URLs da stack local — espelha convenções em apps/web-next/lib/local-stack.ts
 */

import { loadAdminPersist } from "./admin-persist";

export function normalizeStackBase(raw: string | undefined, fallback: string): string {
  const t = raw?.trim().replace(/\/$/, "");
  return t || fallback;
}

export type StackQuickLink = { href: string; label: string; hint: string };

/** Lê a base da API (campo Conexão persistido ou env). */
export function readAdminApiBaseForLinks(): string {
  if (typeof window === "undefined") {
    return normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_API_BASE_URL, "http://localhost:8000");
  }
  const stored = loadAdminPersist().apiBase;
  return normalizeStackBase(stored || process.env.NEXT_PUBLIC_FLUXO_API_BASE_URL, "http://localhost:8000");
}

export function buildAdminOutboundLinks(apiBase: string): StackQuickLink[] {
  const web = normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_WEB_URL, "http://localhost:3000");
  const paperclip = normalizeStackBase(process.env.NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL, "http://localhost:3100");
  const api = normalizeStackBase(apiBase, "http://localhost:8000");

  return [
    { href: web, label: "App cliente", hint: "web-next — caixa e títulos" },
    { href: `${web}/entrada`, label: "Conta / entrada", hint: "Login e empresas" },
    { href: `${web}/agentes`, label: "Assistente agentes", hint: "Fluxo + Paperclip" },
    { href: paperclip, label: "Paperclip", hint: "Board de agentes" },
    { href: `${api}/health`, label: "API health", hint: "FastAPI" },
    { href: `${api}/docs`, label: "OpenAPI", hint: "Swagger UI" },
  ];
}
