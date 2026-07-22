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
} from "@/components/hud-icons";
import { cn } from "@c2i_forum/ui/lib/utils";
import { compactTicketId, formatTicketDate } from "./api";
import type { Ticket } from "./types";

function getStatusBadge(status: Ticket["status"]) {
  const labels = {
    OPEN: "[OPEN]",
    IN_PROGRESS: "[IN_PROGRESS]",
    RESOLVED: "[RESOLVED]",
    CLOSED: "[CLOSED]",
  };
  return (
    <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border border-border/30">
      {labels[status]}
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
  nextCursor,
  isLoadingMore,
  onLoadMore,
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
}) {
  return (
    <>
      <div className="p-4 border-b border-border bg-card/15 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground tracking-wide font-bold">
            // DATABASE_INSPECT: <span className="text-primary">{tickets.length}</span>{" "}
            TICKETS_FOUND
          </div>
          <div className="flex gap-1.5 text-[10px]">
            {["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((filter) => (
              <button
                key={filter}
                onClick={() => onStatusFilterChange(filter)}
                className={cn(
                  "px-2 py-1 border rounded-xs transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96]",
                  statusFilter === filter
                    ? "bg-primary/10 border-primary text-primary font-bold shadow-[0_0_6px_rgba(245,169,127,0.1)]"
                    : "border-border/60 hover:border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* Input Search Console */}
        <div className="relative flex items-center bg-black/30 border border-border/70 rounded px-3 py-2 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
          <span className="text-primary font-bold mr-2 text-xs">$ QUERY:</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="search by id, title or content..."
            className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/45"
          />
          <HudSearch className="size-3.5 text-muted-foreground/60" />
        </div>
      </div>

      {/* Ticket Listing Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {isLoading ? (
          <div className="h-full flex items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudTerminal className="size-8 text-primary/60 mb-3 animate-pulse" />
            <span className="text-xs font-bold text-muted-foreground">
              // QUERYING_TICKET_INDEX
            </span>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center p-8 border border-dashed border-destructive/40 rounded text-center">
            <span className="text-xs font-bold text-destructive">// {error}</span>
          </div>
        ) : tickets.length > 0 ? (
          <>
            {tickets.map((ticket) => {
              const isSelected = selectedTicketId === ticket.id;
              return (
                <div
                  key={ticket.id}
                  onClick={() => onSelect(ticket.id)}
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
                      <span
                        className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors duration-150"
                        title={ticket.id}
                      >
                        {compactTicketId(ticket.id)}
                      </span>
                    </div>
                    {getStatusBadge(ticket.status)}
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
                    {ticket.body}
                  </p>

                  <div className="flex items-center justify-between border-t border-border/30 pt-2.5 text-[10px] text-muted-foreground/80 font-mono">
                    <div className="flex items-center gap-1.5 truncate max-w-[200px]">
                      <HudUser className="size-3 text-muted-foreground/50 shrink-0" />
                      <span className="truncate">{ticket.author.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1">
                        <HudMessage className="size-3 text-muted-foreground/50" />
                        <span className="tabular-nums">{ticket.repliesCount}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <HudClock className="size-3 text-muted-foreground/50" />
                        <span>{formatTicketDate(ticket.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {paginationError && (
              <div className="border border-destructive/30 bg-destructive/5 px-3 py-2 text-[10px] font-mono text-destructive">
                // {paginationError}
              </div>
            )}
            {nextCursor && (
              <button
                type="button"
                onClick={() => onLoadMore()}
                disabled={isLoadingMore}
                className="w-full border border-border/60 bg-card/10 px-3 py-2 font-mono text-[10px] font-bold text-primary transition-[border-color,background-color,transform] duration-150 hover:border-primary/50 hover:bg-primary/10 active:scale-[0.96] disabled:cursor-wait disabled:opacity-60"
              >
                {isLoadingMore ? "QUERYING_NEXT_PAGE..." : "LOAD_MORE_RECORDS"}
              </button>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 border border-dashed border-border/40 rounded text-center">
            <HudTerminal className="size-8 text-muted-foreground/40 mb-3 animate-pulse" />
            <span className="text-xs font-bold text-muted-foreground">
              // NO_RECORDS_MATCH_THE_QUERY
            </span>
            <span className="text-[10px] text-muted-foreground/60 mt-1">
              Try refining search parameters
            </span>
          </div>
        )}
      </div>
    </>
  );
}
