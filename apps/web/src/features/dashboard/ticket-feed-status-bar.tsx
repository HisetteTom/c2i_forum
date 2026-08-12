import { memo } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { useI18n } from "@/lib/i18n";

interface TicketFeedStatusBarProps {
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  totalCount?: number;
  ticketsLength: number;
}

const STATUS_FILTERS = ["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

export const TicketFeedStatusBar = memo(function TicketFeedStatusBar({
  statusFilter,
  onStatusFilterChange,
  totalCount,
  ticketsLength,
}: TicketFeedStatusBarProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2.5 font-mono">
      <div className="hidden sm:block text-xs text-muted-foreground tracking-wide font-bold">
        {t("feed.databaseInspect", { count: totalCount ?? ticketsLength })}
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0 scroll-smooth -mx-1 px-1">
        {STATUS_FILTERS.map((filter) => {
          const isSelected = statusFilter === filter;
          return (
            <button
              type="button"
              key={filter}
              onClick={() => onStatusFilterChange(filter)}
              className={cn(
                "group relative min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 border rounded-xs whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-95 text-[10px] shrink-0 font-mono cursor-pointer overflow-hidden",
                isSelected
                  ? "bg-primary/15 border-primary text-primary font-bold shadow-[0_0_12px_rgba(245,169,127,0.2)]"
                  : "border-border/60 hover:border-primary/50 text-muted-foreground hover:text-foreground hover:bg-muted/20",
              )}
            >
              {isSelected && (
                <span className="absolute inset-0 bg-linear-to-r from-primary/10 via-transparent to-transparent pointer-events-none" />
              )}
              <span className="relative z-10">{t(`status.${filter}`)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
