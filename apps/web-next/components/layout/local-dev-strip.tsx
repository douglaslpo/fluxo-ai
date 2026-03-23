"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { buildWebNextStackLinks, normalizeStackBase } from "../../lib/local-stack";
import { loadFluxoSession, normalizeApiBase } from "../../lib/session";

/**
 * Atalhos para a stack local (admin, Paperclip, API, assistente).
 * Atualiza a URL da API quando a sessão muda (ex.: após /entrada).
 */
export function LocalDevStrip() {
  const [apiBase, setApiBase] = useState("http://localhost:8000");

  const refresh = useCallback(() => {
    const s = loadFluxoSession();
    setApiBase(normalizeApiBase(s.apiBase || process.env.NEXT_PUBLIC_FLUXO_API_BASE_URL || "http://localhost:8000"));
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refresh]);

  const links = useMemo(() => buildWebNextStackLinks(apiBase), [apiBase]);

  return (
    <div className="border-t border-slate-100 bg-gradient-to-r from-slate-50/95 to-brand-50/20">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4 lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">Stack local</span>
          <span className="hidden truncate font-mono text-[10px] text-slate-500 sm:inline" title="Base da API usada nos links">
            API {normalizeStackBase(apiBase, "")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-900"
              title={l.hint}
            >
              {l.label}
              <span className="text-slate-400" aria-hidden>
                ↗
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
