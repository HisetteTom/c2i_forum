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
import { cn } from "@c2i_forum/ui/lib/utils";
import type { Ticket } from "./types";
import { markdownExcerpt } from "@/shared/components/markdown/markdown-utils";

function getStatusBadge(status: Ticket["status"]) {
  const styles = {
    OPEN: "bg-[#f5a97f]/10 text-[#f5a97f] border-[#f5a97f]/30",
    IN_PROGRESS: "bg-[#b7bdf8]/10 text-[#b7bdf8] border-[#b7bdf8]/30",
    RESOLVED: "bg-[#a6da95]/10 text-[#a6da95] border-[#a6da95]/30",
    CLOSED: "bg-muted/20 text-muted-foreground border-muted-foreground/20",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border ${styles[status]}`}
    >
      [{status}]
    </span>
  );
}

function getCategoryIcon(category: Ticket["category"]) {
  const icons = { wifi: HudWifi, software: HudCpu, hardware: HudLaptop, accounts: HudKey };
  const Icon = icons[category];
  return (
    <Icon
      className={`size-3.5 ${category === "wifi" ? "text-[#7dc4e4]" : category === "software" ? "text-[#c6a0f6]" : category === "hardware" ? "text-[#ee99a0]" : "text-[#eed49f]"}`}
    />
  );
}

export function TicketList({
  tickets,
  selectedTicketId,
  onSelect,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
}: {
  tickets: Ticket[];
  selectedTicketId: string;
  onSelect: (id: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
}) {
  return (
    <>
      <div className="p-4 border-b border-border bg-card/15 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground tracking-wide font-bold">
            {"//"} DATABASE_INSPECT: <span className="text-primary">{tickets.length}</span>{" "}
            TICKETS_FOUND
          </div>
          <div className="flex gap-1.5 text-[10px]">
            {["ALL", "OPEN", "IN_PROGRESS", "RESOLVED"].map((filter) => (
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
                {filter}
              </button>
            ))}
          </div>
        </div>
        <div className="relative flex items-center bg-card border border-border/70 rounded px-3 py-2 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)]">
          <span className="text-primary font-bold mr-2 text-xs shrink-0 whitespace-nowrap">
            $ QUERY:
          </span>
          <input
            aria-label="Search tickets by id, title or content"
            type="text"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="search by id, title or content..."
            className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/45"
          />
          <HudSearch className="size-3.5 text-muted-foreground/60" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {tickets.length > 0 ? (
          tickets.map((ticket) => {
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
                {isSelected && (
                  <>
                    <div className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-primary" />
                    <div className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l border-primary" />
                  </>
                )}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    {getCategoryIcon(ticket.category)}
                    <span className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors duration-150">
                      {ticket.id}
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
                  {markdownExcerpt(ticket.body)}
                </p>
                <div className="flex items-center justify-between border-t border-border/30 pt-2.5 text-[10px] text-muted-foreground/80 font-mono">
                  <div className="flex items-center gap-1.5 truncate max-w-[200px]">
                    <HudUser className="size-3 text-muted-foreground/50 shrink-0" />
                    <span className="truncate">{ticket.author}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1">
                      <HudMessage className="size-3 text-muted-foreground/50" />
                      <span className="tabular-nums">{ticket.repliesCount}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <HudClock className="size-3 text-muted-foreground/50" />
                      <span>{ticket.createdAt}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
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
