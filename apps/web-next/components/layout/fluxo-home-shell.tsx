import type { ReactElement, ReactNode } from "react";

import {
  IconBank,
  IconBook,
  IconFileSearch,
  IconHandshake,
  IconMessage,
  IconPlay,
  IconTrending,
  IconWallet,
} from "../ui/nav-icons";

type PageNavItem = { href: string; label: string; icon: ReactElement };

/** Atalhos nesta página — IA, guia e integrações: menu superior global. */
const PAGE_NAV: PageNavItem[] = [
  { href: "/entrada", label: "Conta", icon: <IconPlay className="text-brand-600" /> },
  { href: "#painel-liquidez", label: "Resumo", icon: <IconBook className="text-brand-600" /> },
  { href: "#caixa", label: "Caixa", icon: <IconWallet /> },
  { href: "#ar-ap", label: "Títulos", icon: <IconHandshake /> },
  { href: "#projecao", label: "Projeção", icon: <IconTrending /> },
  { href: "#conciliacao", label: "Extrato", icon: <IconBank /> },
  { href: "#assistente", label: "Pesquisa", icon: <IconFileSearch /> },
  { href: "#status", label: "Alertas", icon: <IconMessage /> },
];

export function FluxoHomeShell({
  children,
  headerAside,
}: {
  children: ReactNode;
  /** Ex.: seletor de empresa (tenant) quando o utilizador tem várias. */
  headerAside?: ReactNode;
}) {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50">
      <header className="sticky top-14 z-20 border-b border-slate-200/90 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85 print:hidden">
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-4 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                <span className="text-brand-600">Fluxo AI.</span> Caixa, títulos e o que vem aí
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                O que já passou, o que está a receber ou pagar e os próximos dias — com IA sobre os vossos documentos,
                quando quiserem.
              </p>
            </div>
            {headerAside ? (
              <div className="shrink-0 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2.5 shadow-sm">
                {headerAside}
              </div>
            ) : null}
          </div>

          <nav
            className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"
            aria-label="Atalhos nesta página"
          >
            {PAGE_NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50/80 hover:text-brand-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                {item.icon}
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 lg:space-y-10 lg:px-8 lg:py-10">{children}</div>
    </div>
  );
}
