import { cn } from "@c2i_forum/ui/lib/utils";
import { useI18n } from "@/lib/i18n";
import { Globe } from "lucide-react";

export function LanguageToggle() {
  const { language, toggleLanguage, t } = useI18n();

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={t("common.switchLanguage")}
      title={t("common.switchLanguage")}
      className={cn(
        "group relative inline-flex items-center justify-center gap-1.5 h-8 px-2 sm:h-9 sm:px-3 rounded border font-mono text-[11px] sm:text-xs font-semibold cursor-pointer select-none transition-all duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
        "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
      )}
    >
      <Globe className="size-3.5 text-primary/80 shrink-0 transition-transform duration-200 group-hover:scale-110" />
      <span>[{language.toUpperCase()}]</span>
    </button>
  );
}
