import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type Props = {
  title: string;
  subtitle?: string;
  className?: string;
  action?: ReactNode;
};

/** Agrupa blocos do painel com hierarquia visual clara. */
export function SectionHeading({ title, subtitle, className, action }: Props) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 border-t border-slate-200/90 pt-8 first:border-t-0 first:pt-0 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div>
        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
