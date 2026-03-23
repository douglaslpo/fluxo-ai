import Link from "next/link";
import type { ReactNode } from "react";

import { LocalDevStrip } from "./local-dev-strip";
import { IconBook, IconHome, IconPlay, IconPlug, IconSparkles, IconTrending } from "../ui/nav-icons";

function HeaderLink({ href, label, shortLabel, icon }: { href: string; label: string; shortLabel?: string; icon: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-brand-700"
    >
      <span className="text-slate-500" aria-hidden>
        {icon}
      </span>
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{shortLabel ?? label}</span>
    </Link>
  );
}

export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90 print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-sm font-bold tracking-tight text-brand-700">
          <IconHome className="h-5 w-5 text-brand-600" />
          <span>Fluxo AI</span>
        </Link>
        <nav
          className="flex flex-wrap items-center justify-end gap-0.5 text-sm font-semibold sm:gap-1"
          aria-label="Principal"
        >
          <HeaderLink href="/" label="Início" shortLabel="Início" icon={<IconHome />} />
          <HeaderLink href="/entrada" label="Conta" shortLabel="Conta" icon={<IconPlay />} />
          <HeaderLink href="/fluxo-real-ia" label="Caixa + IA" shortLabel="Caixa IA" icon={<IconSparkles />} />
          <HeaderLink href="/fluxo-projetado-ia" label="Projeção + IA" shortLabel="Proj. IA" icon={<IconTrending />} />
          <HeaderLink href="/conceitos" label="Guia" shortLabel="Guia" icon={<IconBook />} />
          <HeaderLink href="/agentes" label="Integrações" shortLabel="API" icon={<IconPlug />} />
        </nav>
      </div>
      <LocalDevStrip />
    </header>
  );
}
