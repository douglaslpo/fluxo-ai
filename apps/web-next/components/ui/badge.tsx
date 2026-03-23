import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-800 ring-slate-200",
  success: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  warning: "bg-amber-50 text-amber-900 ring-amber-200",
  danger: "bg-red-50 text-red-900 ring-red-200",
  info: "bg-sky-50 text-sky-900 ring-sky-200",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  title,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  title?: string;
  "aria-label"?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
        tones[tone],
        className,
      )}
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </span>
  );
}
