import {
  HudClock,
  HudCpu,
  HudKey,
  HudLaptop,
  HudMessage,
  HudSearch,
  HudTerminal,
  HudUser,
  HudWifi,
} from "@/shared/components/hud/hud-icons";
import { HudLottieScanner } from "@/shared/components/hud/hud-lottie";
import { cn } from "@c2i_forum/ui/lib/utils";
import { compactTicketId, formatTicketDate } from "@/features/dashboard/api";
import type { Ticket } from "./types";
import { useI18n } from "@/lib/i18n";
import { markdownExcerpt } from "@/shared/components/markdown/markdown-utils";

function getStatusBadge(label: string) {
  return (
    <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border border-border/30">
      [{label}]
    </span>
  );
}
function getCategoryIcon(category: Ticket["category"]) {
  const Icon =
    { wifi: HudWifi, software: HudCpu, hardware: HudLaptop, accounts: HudKey }[
      category.slug as "wifi" | "software" | "hardware" | "accounts"
    ] ?? HudWifi;
  return <Icon className="size-3.5 text-muted-foreground" />;
}

export function TicketFeed({
  tickets,
  selectedTicketId,
  onSelect,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  isLoading,
  error,
  paginationError,
  nextCursor: _nextCursor,
  isLoadingMore: _isLoadingMore,
  onLoadMore: _onLoadMore,
  currentPage = 1,
  totalPages = 1,
  totalCount,
  onPageChange,
  onPrefetchPage,
}: {
  tickets: Ticket[];
  selectedTicketId: string | null;
  onSelect: (id: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  isLoading: boolean;
  error: string | null;
  paginationError: string | null;
  nextCursor: string | null;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  onPrefetchPage?: (page: number) => void;
}) {
  const { language, t, error: translateError } = useI18n();
  return (
    <>
      <div className="p-4 border-b border-border bg-card/15 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground tracking-wide font-bold">
            {t("feed.databaseInspect", { count: totalCount ?? tickets.length })}
          </div>
          <div className="flex gap-1.5 text-[10px]">
            {["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((filter) => (
              <button
                type="button"
                key={filter}
                onClick={() => onStatusFilterChange(filter)}
                className={cn(
                  "px-2 py-1 border rounded-xs transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96]",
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

        {/* Input Search Console */}
        <div className="relative flex items-center bg-card border border-border/70 rounded px-3 py-2 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
          <span className="text-primary font-bold mr-2 text-xs shrink-0 whitespace-nowrap">
            {t("feed.queryLabel")}
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("feed.searchPlaceholder")}
            className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/70"
          />
          <HudSearch className="size-3.5 text-muted-foreground/80" />
        </div>
      </div>

      {/* Ticket Listing Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudLottieScanner className="size-10 mb-3" />
            <span className="text-xs font-bold text-muted-foreground">{t("feed.querying")}</span>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center p-8 border border-dashed border-destructive/40 rounded text-center">
            <span className="text-xs font-bold text-destructive">
              // {translateError(error) || t("feed.unavailable")}
            </span>
          </div>
        ) : tickets.length > 0 ? (
          <>
            {tickets.map((ticket) => {
              const isSelected = selectedTicketId === ticket.id;
              return (
                <div
                  key={ticket.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelect(ticket.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(ticket.id);
                    }
                  }}
                  className={cn(
                    "p-4 border rounded bg-card/25 cursor-pointer relative overflow-hidden transition-[border-color,background-color,transform,box-shadow] duration-200 active:scale-[0.985] group",
                    isSelected
                      ? "border-primary/70 bg-primary/[0.03] shadow-[0_0_12px_rgba(245,169,127,0.08)]"
                      : "border-border/60 hover:border-primary/40 hover:bg-muted/15",
                  )}
                >
                  {/* Concentric Border Detail/Crosshairs */}
                  {isSelected && (
                    <>
                      <div className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-primary" />
                      <div className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l border-primary" />
                    </>
                  )}

                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      {getCategoryIcon(ticket.category)}
                      <div className="flex items-center gap-1">
                        <span className="text-primary font-bold text-[10px] font-mono">#</span>
                        <span
                          className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors duration-150"
                          title={ticket.id}
                        >
                          {compactTicketId(ticket.id)}
                        </span>
                      </div>
                    </div>
                    {getStatusBadge(t(`status.${ticket.status}`))}
                  </div>

                  <h3
                    className={cn(
                      "text-xs font-bold leading-tight mb-2 tracking-tight",
                      isSelected ? "text-primary" : "text-foreground",
                    )}
                  >
                    {ticket.title}
                  </h3>

                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed mb-3">
                    {ticket.bodyExcerpt ?? markdownExcerpt(ticket.body)}
                  </p>

                  <div className="flex items-center justify-between border-t border-border/30 pt-2.5 text-[10px] text-muted-foreground font-mono">
                    <div className="flex items-center gap-1.5 truncate max-w-[200px]">
                      <HudUser className="size-3 text-muted-foreground/80 shrink-0" />
                      <span className="truncate font-medium text-foreground/90">
                        {ticket.author.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1">
                        <HudMessage className="size-3 text-muted-foreground/80" />
                        <span className="tabular-nums font-medium text-foreground/90">
                          {ticket.repliesCount}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <HudClock className="size-3 text-muted-foreground/80" />
                        <span className="font-medium text-foreground/90">
                          {formatTicketDate(ticket.updatedAt, language)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {paginationError && (
              <div className="border border-destructive/30 bg-destructive/5 px-3 py-2 text-[10px] font-mono text-destructive">
                // {translateError(paginationError) || t("feed.nextUnavailable")}
              </div>
            )}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border/40 pt-4 mt-3 font-mono">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => onPageChange?.(currentPage - 1)}
                  onMouseEnter={() => onPrefetchPage?.(currentPage - 1)}
                  className="px-2.5 py-1 border border-border/60 rounded text-[11px] font-bold transition-[border-color,background-color,color,transform] duration-150 hover:border-primary/50 hover:bg-primary/10 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-30"
                >
                  &larr; {language === "fr" ? "PRÉC" : "PREV"}
                </button>

                <div className="flex items-center gap-1 overflow-x-auto max-w-[280px] py-0.5">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                    const isSelected = p === currentPage;
                    return (
                      <button
                        type="button"
                        key={p}
                        onClick={() => onPageChange?.(p)}
                        onMouseEnter={() => onPrefetchPage?.(p)}
                        className={cn(
                          "min-w-[28px] h-7 px-1.5 border rounded text-[11px] font-bold font-mono transition-[border-color,background-color,color,box-shadow,transform] duration-150 active:scale-[0.95]",
                          isSelected
                            ? "bg-primary/15 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.2)]"
                            : "border-border/60 hover:border-primary/40 hover:bg-muted/20 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => onPageChange?.(currentPage + 1)}
                  onMouseEnter={() => onPrefetchPage?.(currentPage + 1)}
                  className="px-2.5 py-1 border border-border/60 rounded text-[11px] font-bold transition-[border-color,background-color,color,transform] duration-150 hover:border-primary/50 hover:bg-primary/10 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-30"
                >
                  {language === "fr" ? "SUIV" : "NEXT"} &rarr;
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudTerminal className="size-8 text-muted-foreground/40 mb-3 animate-pulse" />
            <span className="text-xs font-bold text-muted-foreground">{t("feed.noRecords")}</span>
            <span className="text-[10px] text-muted-foreground/60 mt-1">{t("feed.refine")}</span>
          </div>
        )}
      </div>
    </>
  );
}
