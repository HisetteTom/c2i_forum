import { memo, useEffect, useRef } from "react";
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
        "p-3.5 sm:p-4 border rounded bg-card/25 cursor-pointer relative overflow-hidden transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.985] group select-none flex flex-col gap-2",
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

      {/* Top Reddit-style metadata row: Category, Status, Author, Date tightly packed */}
      <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground flex-wrap">
        <div className="flex items-center gap-1 text-primary font-bold shrink-0">
          {getCategoryIcon(ticket.category)}
          <span className="text-[10px] tracking-tight">[{ticket.category.slug.toUpperCase()}]</span>
        </div>
        <span className="text-border/80 shrink-0 select-none">•</span>
        <StatusBadge status={ticket.status} label={t(`status.${ticket.status}`)} />
        <span className="text-border/80 shrink-0 select-none">•</span>
        <div className="flex items-center gap-1 truncate max-w-[130px] sm:max-w-[170px] text-foreground/90 font-medium shrink-0">
          <HudUser className="size-3 text-muted-foreground/80 shrink-0" />
          <span className="truncate">{ticket.author.name}</span>
        </div>
        <span className="text-border/80 shrink-0 select-none">•</span>
        <div className="flex items-center gap-1 text-muted-foreground/75 shrink-0">
          <HudClock className="size-3 text-muted-foreground/70 shrink-0" />
          <span className="tabular-nums">{formatTicketDate(ticket.updatedAt, language)}</span>
        </div>
      </div>

      {/* Hero Title (Even bigger font, high contrast) */}
      <h3
        className={cn(
          "font-mono text-base sm:text-[17px] md:text-lg font-bold leading-snug tracking-tight line-clamp-2",
          isSelected
            ? "text-primary"
            : "text-foreground group-hover:text-primary transition-colors duration-150",
        )}
        title={ticket.title}
      >
        {ticket.title}
      </h3>

      {/* Body excerpt (Smaller, refined secondary font) */}
      <p className="text-[11px] text-muted-foreground/85 line-clamp-2 leading-relaxed font-mono font-normal">
        {ticket.bodyExcerpt}
      </p>

      {/* Footer / Replies count */}
      <div className="flex items-center justify-between pt-1 border-t border-border/20 font-mono text-[10px]">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-black/25 border border-border/40 text-muted-foreground group-hover:border-primary/30 transition-colors">
          <HudMessage className="size-3 text-muted-foreground/80" />
          <span className="tabular-nums font-semibold text-foreground/90">
            {ticket.repliesCount}
          </span>
          <span className="text-[9px] text-muted-foreground/70">
            {ticket.repliesCount === 1 ? "REPLY" : "REPLIES"}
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
            <div className="flex items-center justify-between border-t border-border/40 pt-4 mt-3 font-mono text-xs select-none">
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
                className="inline-flex items-center justify-center h-8 px-3 border border-border/70 rounded bg-card hover:border-primary/50 hover:bg-muted/20 text-foreground font-semibold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                [{language === "fr" ? "PRÉC" : "PREV"}]
              </button>

              <div className="flex items-center gap-1.5 overflow-x-auto max-w-[280px] py-0.5">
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
                        "min-w-[32px] h-8 px-2 border rounded font-mono text-xs font-bold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.95] cursor-pointer",
                        isSelected
                          ? "bg-primary/20 border-primary text-primary"
                          : "bg-card border-border/60 hover:border-primary/50 hover:bg-muted/20 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {p < 10 ? `0${p}` : p}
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
                className="inline-flex items-center justify-center h-8 px-3 border border-border/70 rounded bg-card hover:border-primary/50 hover:bg-muted/20 text-foreground font-semibold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                [{language === "fr" ? "SUIV" : "NEXT"}]
              </button>
            </div>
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
