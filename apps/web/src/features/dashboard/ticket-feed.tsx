import { memo } from "react";
import { TicketFeedFilterBar } from "./ticket-feed-filter-bar";
import { TicketCardSkeleton } from "./dashboard-skeleton";
import { HudClock, HudMessage, HudTerminal, HudUser } from "@/shared/components/hud/hud-icons";
import { CategoryIcon } from "@/shared/components/category/category-icon";
import { cn } from "@c2i_forum/ui/lib/utils";
import { formatTicketDate, type ForumCategory } from "@/features/dashboard/api";
import type { TicketSummary } from "./types";
import { useI18n } from "@/lib/i18n";
import type { Language } from "@/lib/i18n-core";
import { logTelemetry } from "@/lib/telemetry";

import { StatusBadge } from "@/shared/components/hud/status-badge";

function getCategoryIcon(category: TicketSummary["category"]) {
  return (
    <CategoryIcon
      name={category.icon}
      className="size-3.5 text-primary shrink-0 transition-colors duration-150 group-hover:text-primary"
    />
  );
}

interface TicketCardProps {
  ticket: TicketSummary;
  isSelected: boolean;
  onSelect: (id: string) => void;
  language: Language;
  t: (key: string, values?: Record<string, string | number>) => string;
}

const statusTopBorderColors = {
  OPEN: "border-t-primary/70",
  IN_PROGRESS: "border-t-[#b7bdf8]/70",
  RESOLVED: "border-t-[#a6da95]/70",
  CLOSED: "border-t-[#8087a2]/40",
} as const satisfies Record<string, string>;

export const TicketCard = memo(function TicketCard({
  ticket,
  isSelected,
  onSelect,
  language,
  t,
}: TicketCardProps) {
  const topAccent = statusTopBorderColors[ticket.status] ?? "border-t-border/60";

  return (
    <div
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
        "p-3.5 sm:p-4 border border-t-2 rounded-xs bg-card/25 cursor-pointer relative overflow-hidden transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.985] group select-none flex flex-col gap-2",
        topAccent,
        isSelected
          ? "border-primary/80 bg-primary/[0.04] shadow-[0_0_16px_rgba(245,169,127,0.14)]"
          : "border-border/60 hover:border-primary/50 hover:bg-muted/15",
      )}
    >
      {/* Concentric Border Detail/Crosshairs */}
      {isSelected && (
        <>
          <div className="absolute -top-px -left-px w-2 h-2 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2 h-2 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2 h-2 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2 h-2 border-b border-r border-primary pointer-events-none z-10" />
        </>
      )}

      {/* Top metadata row: Category, Status, Author, Date tightly packed */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
        <div className="flex items-center gap-1 text-primary font-semibold shrink-0 font-sans">
          {getCategoryIcon(ticket.category)}
          <span className="text-xs tracking-tight">{ticket.category.name}</span>
        </div>
        <span className="text-border/80 shrink-0 select-none">•</span>
        <StatusBadge status={ticket.status} label={t(`status.${ticket.status}`)} />
        <span className="text-border/80 shrink-0 select-none">•</span>
        <div className="flex items-center gap-1 truncate max-w-[130px] sm:max-w-[170px] text-foreground/90 font-medium shrink-0 font-sans">
          <HudUser className="size-3 text-muted-foreground/80 shrink-0" />
          <span className="truncate">{ticket.author.name}</span>
        </div>
        <span className="text-border/80 shrink-0 select-none">•</span>
        <div className="flex items-center gap-1 text-muted-foreground/75 shrink-0 font-mono text-[10.5px]">
          <HudClock className="size-3 text-muted-foreground/70 shrink-0" />
          <span className="tabular-nums">{formatTicketDate(ticket.updatedAt, language)}</span>
        </div>
      </div>

      {/* Hero Title */}
      <h3
        className={cn(
          "font-sans text-base sm:text-[17px] font-semibold leading-snug tracking-tight line-clamp-2",
          isSelected
            ? "text-primary"
            : "text-foreground group-hover:text-primary transition-colors duration-150",
        )}
        title={ticket.title}
      >
        {ticket.title}
      </h3>

      {/* Body excerpt */}
      <p className="text-xs sm:text-[13px] text-muted-foreground/80 line-clamp-2 leading-relaxed font-sans">
        {ticket.bodyExcerpt}
      </p>

      {/* Footer / Replies count */}
      <div className="flex items-center justify-between pt-1 border-t border-border/20 text-xs">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-black/25 border border-border/40 text-muted-foreground group-hover:border-primary/30 transition-colors">
          <HudMessage className="size-3 text-muted-foreground/80" />
          <span className="tabular-nums font-semibold text-foreground/90 font-mono text-[11px]">
            {ticket.repliesCount}
          </span>
          <span className="text-[11px] text-muted-foreground/70 font-sans">
            {ticket.repliesCount === 1 ? "reply" : "replies"}
          </span>
        </div>
      </div>
    </div>
  );
});

const EMPTY_CATEGORIES: ForumCategory[] = [];

export function TicketFeed({
  tickets,
  selectedTicketId,
  onSelect,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  activeCategory = null,
  onCategoryChange = () => {},
  categories = EMPTY_CATEGORIES,
  isLoading,
  error,
  currentPage = 1,
  totalPages = 1,
  totalCount,
  onPageChange,
  onPrefetchPage,
}: {
  tickets: TicketSummary[];
  selectedTicketId: string | null;
  onSelect: (id: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  activeCategory?: string | null;
  onCategoryChange?: (category: string | null) => void;
  categories?: ForumCategory[];
  isLoading: boolean;
  error: string | null;
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  onPrefetchPage?: (page: number) => void;
}) {
  const { language, t, error: translateError } = useI18n();
  return (
    <>
      <div className="p-2 sm:p-4 border-b border-border bg-card/15">
        <TicketFeedFilterBar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          statusFilter={statusFilter}
          onStatusFilterChange={onStatusFilterChange}
          activeCategory={activeCategory}
          onCategoryChange={onCategoryChange}
          categories={categories}
          totalCount={totalCount}
          ticketsLength={tickets.length}
        />
      </div>

      {/* Ticket Listing Feed */}
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5">
        {isLoading ? (
          <>
            {Array.from({ length: 5 }, (_, i) => (
              <TicketCardSkeleton key={i} />
            ))}
          </>
        ) : error ? (
          <div className="h-full flex items-center justify-center p-8 border border-dashed border-destructive/40 rounded text-center">
            <span className="text-xs font-bold text-destructive">
              {translateError(error) || t("feed.unavailable")}
            </span>
          </div>
        ) : tickets.length > 0 ? (
          <>
            {tickets.map((ticket) => (
              <TicketCard
                key={ticket.id}
                ticket={ticket}
                isSelected={selectedTicketId === ticket.id}
                onSelect={onSelect}
                language={language}
                t={t}
              />
            ))}
            {/* Pagination Controls with Background Query Prefetch on Hover */}
            <div className="flex items-center justify-between border-t border-border/40 pt-4 mt-3 font-sans text-xs select-none">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onPageChange?.(currentPage - 1)}
                onMouseEnter={() => {
                  if (currentPage > 1) {
                    onPrefetchPage?.(currentPage - 1);
                    logTelemetry(`PREFETCH: PAGE [${currentPage - 1}]`);
                  }
                }}
                className="inline-flex items-center justify-center min-h-[40px] px-3 sm:min-h-8 sm:h-8 sm:px-3 border border-border/70 rounded-md bg-card hover:border-primary/50 hover:bg-muted/20 text-foreground font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none cursor-pointer text-xs"
              >
                {language === "fr" ? "Précédent" : "Previous"}
              </button>

              {/* Mobile compact page readout */}
              <div className="sm:hidden font-mono text-xs text-muted-foreground tabular-nums px-2">
                {currentPage} / {Math.max(totalPages, 1)}
              </div>

              {/* Desktop numbered page buttons */}
              <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto max-w-[280px] py-0.5">
                {Array.from({ length: Math.max(totalPages, 1) }, (_, i) => i + 1).map((p) => {
                  const isSelected = p === currentPage;
                  return (
                    <button
                      type="button"
                      key={p}
                      onClick={() => onPageChange?.(p)}
                      onMouseEnter={() => {
                        onPrefetchPage?.(p);
                        logTelemetry(`PREFETCH: PAGE [${p}]`);
                      }}
                      className={cn(
                        "min-w-[32px] h-8 px-2 border rounded font-mono text-xs font-bold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.95] cursor-pointer flex items-center justify-center",
                        isSelected
                          ? "bg-primary/20 border-primary text-primary"
                          : "bg-card border-border/60 hover:border-primary/50 hover:bg-muted/20 text-muted-foreground hover:text-foreground",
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
                onMouseEnter={() => {
                  if (currentPage < totalPages) {
                    onPrefetchPage?.(currentPage + 1);
                    logTelemetry(`PREFETCH: PAGE [${currentPage + 1}]`);
                  }
                }}
                className="inline-flex items-center justify-center min-h-[40px] px-3 sm:min-h-8 sm:h-8 sm:px-3 border border-border/70 rounded-md bg-card hover:border-primary/50 hover:bg-muted/20 text-foreground font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none cursor-pointer text-xs"
              >
                {language === "fr" ? "Suivant" : "Next"}
              </button>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudTerminal className="size-8 text-muted-foreground/40 mb-3 animate-pulse" />
            <span className="text-xs font-bold text-muted-foreground">{t("feed.noRecords")}</span>
            <span className="text-[10px] text-muted-foreground/60 mt-1">{t("feed.refine")}</span>
            {(searchQuery.trim() || activeCategory || statusFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  onCategoryChange(null);
                  onStatusFilterChange("ALL");
                }}
                className="mt-4 inline-flex items-center justify-center min-h-[44px] sm:min-h-8 px-4 py-2 sm:py-1 rounded border border-primary/60 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold transition-[background-color,border-color,transform] active:scale-95 cursor-pointer shadow-[0_0_8px_rgba(245,169,127,0.1)]"
              >
                {language === "fr" ? "Réinitialiser les filtres" : "Reset all filters"}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
