import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type Props = {
  id?: string;
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * Secção opcionalmente recolhida — esconde complexidade até o usuário precisar
 * (ex.: conciliação, integrações).
 */
export function CollapsibleSection({ id, title, subtitle, defaultOpen = false, children, className }: Props) {
  return (
    <details
      id={id}
      open={defaultOpen}
      className={cn(
        "scroll-mt-40 group rounded-xl border border-slate-200/90 bg-white shadow-card",
        className,
      )}
    >
      <summary className="cursor-pointer list-none border-b border-slate-100 bg-slate-50/80 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">{title}</span>
            {subtitle ? <p className="mt-1 text-sm leading-relaxed text-slate-600">{subtitle}</p> : null}
          </div>
          <span
            className="mt-1 shrink-0 text-xs font-bold text-brand-600 transition group-open:rotate-180"
            aria-hidden
          >
            ▼
          </span>
        </div>
      </summary>
      <div className="p-5">{children}</div>
    </details>
  );
}
