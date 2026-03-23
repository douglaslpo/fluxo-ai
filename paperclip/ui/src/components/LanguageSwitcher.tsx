import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import type { PaperclipLocale } from "@/i18n";
import { cn } from "@/lib/utils";

const OPTIONS: { value: PaperclipLocale; labelKey: string }[] = [
  { value: "en", labelKey: "language.en" },
  { value: "pt-BR", labelKey: "language.ptBR" },
];

interface LanguageSwitcherProps {
  className?: string;
  selectClassName?: string;
  showIcon?: boolean;
}

export function LanguageSwitcher({
  className,
  selectClassName,
  showIcon = true,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();

  return (
    <label className={cn("flex items-center gap-2 text-muted-foreground", className)}>
      {showIcon ? <Languages className="h-4 w-4 shrink-0" aria-hidden /> : null}
      <span className="sr-only">{t("language.label")}</span>
      <select
        aria-label={t("language.label")}
        value={i18n.language.startsWith("pt") ? "pt-BR" : "en"}
        onChange={(e) => {
          void i18n.changeLanguage(e.target.value as PaperclipLocale);
        }}
        className={cn(
          "max-w-[9rem] rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground",
          selectClassName,
        )}
      >
        {OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {t(opt.labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
}
