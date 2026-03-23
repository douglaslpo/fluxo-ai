"use client";

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "../../lib/cn";

type InfoTipProps = {
  /** Rótulo curto para leitores de tela (ex.: nome do KPI). */
  label: string;
  /** Texto explicativo em linguagem simples. */
  text: string;
  className?: string;
};

/**
 * Botão (i) com explicação — clique abre/fecha; útil em mobile onde `title` não existe.
 */
export function InfoTip({ label, text, className }: InfoTipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <span ref={rootRef} className={cn("relative inline-flex align-middle print:hidden", className)}>
      <button
        type="button"
        className="inline-flex h-4 min-h-[1rem] w-4 min-w-[1rem] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[9px] font-bold leading-none text-slate-500 shadow-sm hover:border-brand-300 hover:text-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`O que significa: ${label}`}
        title={text}
        onClick={() => setOpen((v) => !v)}
      >
        i
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          className="absolute left-1/2 top-full z-30 mt-1 w-[min(16rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] leading-snug text-slate-600 shadow-lg sm:left-0 sm:translate-x-0"
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
