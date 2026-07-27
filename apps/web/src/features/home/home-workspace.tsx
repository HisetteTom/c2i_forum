import { useMemo, useState } from "react";
import Sidebar from "@/shared/components/layout/sidebar";
import { NewTicketForm } from "./new-ticket-form";
import { TicketDetail } from "./ticket-detail";
import { TicketList } from "./ticket-list";
import { INITIAL_TICKETS, type Ticket } from "./types";

export function HomeComponent() {
  const [tickets, setTickets] = useState<Ticket[]>(INITIAL_TICKETS);
  const [activeNav, setActiveNav] = useState("all-tickets");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedTicketId, setSelectedTicketId] = useState("TKT-1089");
  const [commentInput, setCommentInput] = useState("");
  const filteredTickets = useMemo(
    () =>
      tickets.filter((ticket) => {
        if (activeNav === "my-tickets" && ticket.author !== "anonymous@student.junia.com")
          return false;
        if (activeCategory && ticket.category !== activeCategory) return false;
        if (statusFilter !== "ALL" && ticket.status !== statusFilter) return false;
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          return (
            ticket.id.toLowerCase().includes(query) ||
            ticket.title.toLowerCase().includes(query) ||
            ticket.body.toLowerCase().includes(query)
          );
        }
        return true;
      }),
    [tickets, activeNav, activeCategory, statusFilter, searchQuery],
  );
  const selectedTicket = useMemo(
    () => tickets.find((ticket) => ticket.id === selectedTicketId) ?? tickets[0] ?? null,
    [tickets, selectedTicketId],
  );
  const handleAddComment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!commentInput.trim() || !selectedTicket) return;
    const newComment = {
      id: `c_${Date.now()}`,
      author: "anonymous@student.junia.com",
      body: commentInput.trim(),
      createdAt: "Just now",
      isTechnician: false,
    };
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === selectedTicket.id
          ? {
              ...ticket,
              repliesCount: ticket.repliesCount + 1,
              comments: [...ticket.comments, newComment],
            }
          : ticket,
      ),
    );
    setCommentInput("");
  };
  return (
    <div className="grid grid-cols-[260px_1fr] h-full overflow-hidden bg-background relative text-foreground font-mono">
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />
      <Sidebar
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
      />
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] h-full overflow-hidden relative z-10">
        <div className="flex flex-col h-full border-r border-border overflow-hidden">
          {activeNav === "new-ticket" ? (
            <NewTicketForm
              onSubmit={(ticket) => {
                setTickets((current) => [ticket, ...current]);
                setSelectedTicketId(ticket.id);
                setActiveNav("all-tickets");
              }}
              onCancel={() => setActiveNav("all-tickets")}
            />
          ) : (
            <TicketList
              tickets={filteredTickets}
              selectedTicketId={selectedTicketId}
              onSelect={setSelectedTicketId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
            />
          )}
        </div>
        <TicketDetail
          ticket={selectedTicket}
          commentInput={commentInput}
          onCommentInputChange={setCommentInput}
          onAddComment={handleAddComment}
        />
      </div>
    </div>
  );
}
