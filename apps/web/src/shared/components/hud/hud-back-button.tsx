import { memo } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@c2i_forum/ui/lib/utils";

interface HudBackButtonProps {
  onClick?: () => void;
  label?: string;
  mobileLabel?: string;
  className?: string;
}

export const HudBackButton = memo(function HudBackButton({
  onClick,
  label,
  mobileLabel,
  className,
}: HudBackButtonProps) {
  const { language, t } = useI18n();
  const displayLabel = label ?? t("common.backToTickets");
  const displayMobileLabel = mobileLabel ?? (language === "fr" ? "Retour" : "Back");

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative inline-flex items-center justify-center px-2.5 py-1 sm:px-3 sm:py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 hover:border-primary text-primary font-mono text-[11px] sm:text-xs font-bold rounded-xs transition-[background-color,border-color,color,box-shadow,transform] duration-200 shadow-[0_0_10px_rgba(245,169,127,0.1)] hover:shadow-[0_0_14px_rgba(245,169,127,0.25)] active:scale-95 cursor-pointer shrink-0 overflow-hidden",
        className,
      )}
    >
      <span className="absolute inset-0 bg-linear-to-r from-primary/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
      <span className="relative z-10 flex items-center gap-1.5">
        <span className="text-[10px] text-primary/80 group-hover:text-primary transition-colors">
          ≪
        </span>
        <span className="hidden sm:inline">{displayLabel}</span>
        <span className="sm:hidden">{displayMobileLabel}</span>
      </span>
    </button>
  );
});
