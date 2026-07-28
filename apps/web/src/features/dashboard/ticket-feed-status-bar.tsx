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
        {STATUS_FILTERS.map((filter) => (
          <button
            type="button"
            key={filter}
            onClick={() => onStatusFilterChange(filter)}
            className={cn(
              "min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 border rounded-xs whitespace-nowrap transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] text-[10px] shrink-0",
              statusFilter === filter
                ? "bg-primary/10 border-primary text-primary font-bold shadow-[0_0_6px_rgba(245,169,127,0.1)]"
                : "border-border/60 hover:border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`status.${filter}`)}
          </button>
        ))}
      </div>
    </div>
  );
});
