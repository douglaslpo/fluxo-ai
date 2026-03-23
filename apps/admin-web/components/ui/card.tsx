import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type Props = {
  id?: string;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
};

export function Card({ id, title, description, children, className, noPadding }: Props) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-card",
        className,
      )}
    >
      {(title ?? description) ? (
        <header className="border-b border-slate-100 bg-slate-50/80 px-5 py-4">
          {title ? <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2> : null}
          {description ? <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p> : null}
        </header>
      ) : null}
      <div className={noPadding ? undefined : "p-5"}>{children}</div>
    </section>
  );
}
