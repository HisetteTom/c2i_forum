import { memo, useEffect, useRef } from "react";
import { TicketFeedStatusBar } from "./ticket-feed-status-bar";
import {
  HudClock,
  HudMessage,
  HudSearch,
  HudTerminal,
  HudUser,
} from "@/shared/components/hud/hud-icons";
import { CategoryIcon } from "@/shared/components/category/category-icon";
import { HudLottieScanner } from "@/shared/components/hud/hud-lottie";
import { cn } from "@c2i_forum/ui/lib/utils";
import { formatTicketDate } from "@/features/dashboard/api";
import type { TicketSummary } from "./types";
import { useI18n } from "@/lib/i18n";
import type { Language } from "@/lib/i18n-core";

function getStatusBadge(label: string) {
  return (
    <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border border-border/30 status-badge-morph">
      [{label}]
    </span>
  );
}
function getCategoryIcon(category: TicketSummary["category"]) {
  return (
    <CategoryIcon
      name={category.icon}
      className="size-4 text-primary/80 transition-colors duration-150 group-hover:text-primary"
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

export const TicketCard = memo(function TicketCard({
  ticket,
  isSelected,
  onSelect,
  language,
  t,
}: TicketCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerFrame = useRef<number | null>(null);
  const pointerPosition = useRef({ clientX: 0, clientY: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    pointerPosition.current = { clientX: e.clientX, clientY: e.clientY };
    if (pointerFrame.current !== null) return;
    pointerFrame.current = requestAnimationFrame(() => {
      pointerFrame.current = null;
      const card = cardRef.current;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--spotlight-x", `${pointerPosition.current.clientX - rect.left}px`);
      card.style.setProperty("--spotlight-y", `${pointerPosition.current.clientY - rect.top}px`);
    });
  };

  useEffect(
    () => () => {
      if (pointerFrame.current !== null) cancelAnimationFrame(pointerFrame.current);
    },
    [],
  );

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(ticket.id)}
      onMouseMove={handleMouseMove}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(ticket.id);
        }
      }}
      className={cn(
        "p-4 border rounded bg-card/25 cursor-pointer relative overflow-hidden transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.985] group select-none",
        isSelected
          ? "border-primary/80 bg-primary/[0.04] shadow-[0_0_16px_rgba(245,169,127,0.14)]"
          : "border-border/60 hover:border-primary/50 hover:bg-muted/15",
      )}
    >
      {/* ReactBits Spotlight Cursor Highlight Glow */}
      <div
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(140px circle at var(--spotlight-x, 0px) var(--spotlight-y, 0px), rgba(245, 169, 127, 0.1), transparent 80%)",
        }}
      />
      {/* Concentric Border Detail/Crosshairs */}
      {isSelected && (
        <>
          <div className="absolute -top-px -left-px w-2 h-2 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2 h-2 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2 h-2 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2 h-2 border-b border-r border-primary pointer-events-none z-10" />
        </>
      )}

      <div className="flex items-center justify-between gap-2.5 mb-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {getCategoryIcon(ticket.category)}
          <h3
            className={cn(
              "font-mono text-xs font-bold leading-snug tracking-tight truncate",
              isSelected
                ? "text-primary"
                : "text-foreground group-hover:text-primary transition-colors duration-150",
            )}
            title={ticket.title}
          >
            {ticket.title}
          </h3>
        </div>
        <div className="shrink-0">{getStatusBadge(t(`status.${ticket.status}`))}</div>
      </div>

      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed mb-3">
        {ticket.bodyExcerpt}
      </p>

      <div className="flex items-center justify-between border-t border-border/30 pt-2.5 text-[10px] text-muted-foreground font-mono">
        <div className="flex items-center gap-1.5 truncate max-w-[200px]">
          <HudUser className="size-3 text-muted-foreground/80 shrink-0" />
          <span className="truncate font-medium text-foreground/90">{ticket.author.name}</span>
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
});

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
  tickets: TicketSummary[];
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
      <div className="p-2 sm:p-4 border-b border-border bg-card/15 flex flex-col gap-2 sm:gap-3">
        <TicketFeedStatusBar
          statusFilter={statusFilter}
          onStatusFilterChange={onStatusFilterChange}
          totalCount={totalCount}
          ticketsLength={tickets.length}
        />

        {/* Input Search Console */}
        <div className="relative flex items-center bg-card border border-border/70 rounded px-2.5 py-1.5 sm:py-2 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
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
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5">
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudLottieScanner className="size-10 mb-3" />
            <span className="text-xs font-bold text-muted-foreground">{t("feed.querying")}</span>
          </div>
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
