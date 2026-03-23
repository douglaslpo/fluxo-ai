import type { ReactNode } from "react";

import { AdminQuickLinks } from "./admin-quick-links";

const NAV = [
  { href: "#inicio", label: "Início" },
  { href: "#conexao", label: "Conexão" },
  { href: "#tenant", label: "Tenant" },
  { href: "#pedidos-cadastro", label: "Cadastros" },
  { href: "#organismo", label: "Empresas" },
  { href: "#tickets", label: "Tickets" },
  { href: "#auditoria", label: "Auditoria" },
  { href: "#runs", label: "Runs" },
  { href: "#ops", label: "KPIs" },
  { href: "#llm", label: "LLM" },
  { href: "#presets", label: "Presets" },
  { href: "#playbooks", label: "Playbooks" },
  { href: "#paperclip", label: "Paperclip" },
  { href: "#agent-evolucao", label: "Conhecimento" },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100/90 via-slate-50 to-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 shadow-card-md backdrop-blur-md supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-4 lg:space-y-4 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Fluxo AI</p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">Admin Global</h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                Operação da plataforma: cadastros, empresas, tickets, auditoria, custos de agentes e integração{" "}
                <strong className="font-semibold text-slate-800">Paperclip ↔ Fluxo</strong>. Requer token{" "}
                <strong className="font-semibold text-slate-800">admin da plataforma</strong>.
              </p>
            </div>
            <AdminQuickLinks />
          </div>
          <nav
            className="-mx-1 flex max-w-full gap-2 overflow-x-auto pb-1 pt-0.5 [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300"
            aria-label="Secções do painel"
          >
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 lg:space-y-10 lg:px-8 lg:py-10">{children}</main>
    </div>
  );
}
