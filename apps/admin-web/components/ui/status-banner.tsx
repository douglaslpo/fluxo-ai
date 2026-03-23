import { cn } from "../../lib/cn";

type Tone = "neutral" | "success" | "error" | "warning";

const tones: Record<Tone, string> = {
  neutral: "border-slate-200 bg-slate-50 text-slate-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  error: "border-red-200 bg-red-50 text-red-900",
  warning: "border-amber-200 bg-amber-50 text-amber-950",
};

export function StatusBanner({ message, tone = "neutral" }: { message: string; tone?: Tone }) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-lg border px-4 py-3 text-sm font-medium",
        tones[tone],
      )}
    >
      {message}
    </div>
  );
}
