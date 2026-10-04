import { cn } from "@c2i_forum/ui/lib/utils";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/shared/components/layout/theme-provider";
import { useI18n } from "@/lib/i18n";

export function ModeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  const isDark = (resolvedTheme || theme) === "dark";

  const handleToggle = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={t("common.toggleTheme")}
      title={t("common.toggleTheme")}
      className={cn(
        "group relative inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:h-9 sm:w-auto px-0 sm:px-3 rounded border font-mono text-xs font-semibold cursor-pointer select-none transition-all duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
        "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
      )}
    >
      {isDark ? (
        <Moon className="size-3.5 text-primary shrink-0 transition-transform duration-200 group-hover:scale-110" />
      ) : (
        <Sun className="size-3.5 text-primary shrink-0 transition-transform duration-200 group-hover:scale-110" />
      )}
      <span className="hidden sm:inline truncate uppercase">
        [{isDark ? t("common.dark") : t("common.light")}]
      </span>
    </button>
  );
}
