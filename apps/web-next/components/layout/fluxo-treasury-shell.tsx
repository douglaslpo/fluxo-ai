import Link from "next/link";
import type { ReactNode } from "react";

const CROSS_LINKS = [
  { href: "/", label: "Início" },
  { href: "/fluxo-real-ia", label: "Caixa real + IA" },
  { href: "/fluxo-projetado-ia", label: "Projeção + IA" },
  { href: "/conceitos", label: "Guia do fluxo" },
  { href: "/agentes", label: "Integrações" },
] as const;

export type FluxoTreasuryShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
};

/**
 * Shell para telas dedicadas ao copiloto de tesouraria (sem âncoras da home).
 */
export function FluxoTreasuryShell({ eyebrow, title, description, children }: FluxoTreasuryShellProps) {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50">
      <header className="sticky top-14 z-20 border-b border-slate-200/90 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-4 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">{eyebrow}</p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">{title}</h1>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
            <nav
              className="flex flex-wrap gap-2 lg:justify-end"
              aria-label="Navegação entre fluxos com IA"
            >
              {CROSS_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-900"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 lg:space-y-10 lg:px-8 lg:py-10">{children}</div>
    </div>
  );
}
