"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { buildAdminOutboundLinks, readAdminApiBaseForLinks } from "../../lib/local-stack";

/** Atalhos para web-next, Paperclip e API (URLs via NEXT_PUBLIC_* e campo Conexão persistido). */
export function AdminQuickLinks() {
  const [apiBase, setApiBase] = useState("http://localhost:8000");

  const refresh = useCallback(() => {
    setApiBase(readAdminApiBaseForLinks());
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

  const links = useMemo(() => buildAdminOutboundLinks(apiBase), [apiBase]);

  return (
    <div className="flex w-full max-w-xl flex-col gap-2 lg:max-w-none lg:items-end">
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Stack local</span>
        <span className="hidden max-w-[200px] truncate font-mono text-[10px] text-slate-500 sm:inline" title="Base da API">
          {apiBase}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {links.map((l) => (
          <a
            key={l.href + l.label}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-900"
            title={l.hint}
          >
            {l.label}
            <span className="text-[10px] font-normal text-slate-400" aria-hidden>
              ↗
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
