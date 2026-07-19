import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { 
  Search, 
  MessageSquare, 
  User, 
  Clock, 
  Terminal,
  Send,
  Wifi,
  Cpu,
  Laptop,
  Key
} from "lucide-react";
import Sidebar from "@/components/sidebar";
import CategoryManagement, { type ForumCategory } from "@/components/category-management";
import { cn } from "@c2i_forum/ui/lib/utils";
import { env } from "@c2i_forum/env/web";
import {
  HudSearch,
  HudMessage,
  HudUser,
  HudClock,
  HudTerminal,
  HudSend,
  HudWifi,
  HudCpu,
  HudLaptop,
  HudKey
} from "@/components/hud-icons";

export const Route = createFileRoute("/_auth/dashboard")({
  component: RouteComponent,
});

interface Comment {
  id: string;
  author: string;
  authorEmail?: string;
  body: string;
  createdAt: string;
  isTechnician: boolean;
}

interface Ticket {
  id: string;
  title: string;
  body: string;
  category: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  author: string;
  authorEmail?: string;
  assigned: string;
  repliesCount: number;
  createdAt: string;
  comments: Comment[];
}

const INITIAL_TICKETS: Ticket[] = [
  {
    id: "TKT-1089",
    title: "WiFi connection drops constantly on library 2nd floor",
    body: "Signal level seems high, but the connection times out every 5-10 minutes on macOS Sequoia. Already tried renewing DHCP lease and forgetting network. Other students around the wood tables are experiencing the same issue. Possible AP overload?",
    category: "wifi",
    status: "OPEN",
    author: "Alex Bernard",
    authorEmail: "a.bernard@student.junia.com",
    assigned: "UNASSIGNED",
    repliesCount: 2,
    createdAt: "10m ago",
    comments: [
      {
        id: "c1",
        author: "Marie Legrand",
        authorEmail: "m.legrand@student.junia.com",
        body: "Same here on Windows 11. It connects but says 'No Internet' after a few minutes.",
        createdAt: "5m ago",
        isTechnician: false
      },
      {
        id: "c2",
        author: "C2I Monitor",
        body: "Automated alert: AP-LIB-02 shows high channel utilization (92% on 5GHz).",
        createdAt: "2m ago",
        isTechnician: true
      }
    ]
  },
  {
    id: "TKT-1084",
    title: "Matlab license activation failure - Error -9",
    body: "Trying to launch Matlab on my student laptop but getting 'License Manager Error -9'. The campus activation key we received in the student email back in September seems expired or invalid. Need updated activation file.",
    category: "software",
    status: "IN_PROGRESS",
    author: "Julien Martin",
    authorEmail: "j.martin@student.junia.com",
    assigned: "c2i_tech_01",
    repliesCount: 1,
    createdAt: "2h ago",
    comments: [
      {
        id: "c3",
        author: "C2I Technician 01",
        body: "Looking into this. It seems the central Junia license portal is under maintenance. I will verify if we can issue a temporary stand-alone license file.",
        createdAt: "1h ago",
        isTechnician: true
      }
    ]
  },
  {
    id: "TKT-1065",
    title: "Unable to synchronize Junia portal account credentials",
    body: "Password change on the main Junia website was successful, but I cannot access my school email or MS Teams. It says 'Wrong password'. It seems the Active Directory synchronization is stuck for my account.",
    category: "accounts",
    status: "RESOLVED",
    author: "Marie Legrand",
    authorEmail: "m.legrand@student.junia.com",
    assigned: "c2i_tech_02",
    repliesCount: 2,
    createdAt: "1d ago",
    comments: [
      {
        id: "c4",
        author: "C2I Technician 02",
        body: "Triggered a manual synchronization on your account object. Could you test logging in again in 5 minutes?",
        createdAt: "18h ago",
        isTechnician: true
      },
      {
        id: "c5",
        author: "Marie Legrand",
        authorEmail: "m.legrand@student.junia.com",
        body: "Confirming it works now! Thanks for the quick fix.",
        createdAt: "17h ago",
        isTechnician: false
      }
    ]
  }
];

interface NewTicketFormProps {
  onSubmit: (newTicket: Ticket) => void;
  onCancel: () => void;
  currentUserEmail: string;
  categories: ForumCategory[];
}

function NewTicketForm({ onSubmit, onCancel, currentUserEmail, categories }: NewTicketFormProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Ticket["category"]>("");
  const [body, setBody] = useState("");

  useEffect(() => {
    setCategory((current) => current || categories[0]?.slug || "");
  }, [categories]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    const newTicket: Ticket = {
      id: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      title: title.trim(),
      body: body.trim(),
      category,
      status: "OPEN",
      author: "You",
      authorEmail: currentUserEmail,
      assigned: "UNASSIGNED",
      repliesCount: 0,
      createdAt: "Just now",
      comments: []
    };
    onSubmit(newTicket);
  };

  const categoriesList = categories.map((item) => ({
    id: item.slug,
    label: item.name,
    icon: HudTerminal,
  }));

  return (
    <div className="flex flex-col h-full bg-card/5">
      {/* Form Header */}
      <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
        <span className="text-xs font-bold text-foreground tracking-wide font-mono">// INITIALIZE_NEW_TICKET_SEQUENCE</span>
        <button
          type="button"
          onClick={onCancel}
          className="text-[10px] text-muted-foreground hover:text-primary transition-[border-color,color,transform] border border-border/40 hover:border-primary/40 px-2 py-0.5 rounded-xs active:scale-95 cursor-pointer font-mono"
        >
          [ABORT_SEQUENCE]
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Title input */}
        <div className="space-y-2">
          <label className="text-[10px] text-primary/80 font-bold block font-mono">// ENTER_TICKET_TITLE</label>
          <div className="relative flex items-center bg-black/30 border border-border/70 rounded px-3 py-2.5 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
            <span className="text-primary font-bold mr-2 text-xs font-mono">&gt;</span>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Descriptive summary of the issue..."
              className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35"
            />
          </div>
        </div>

        {/* Category Select Grid */}
        <div className="space-y-2">
          <label className="text-[10px] text-primary/80 font-bold block font-mono">// SELECT_SYSTEM_DOMAIN</label>
          <div className="grid grid-cols-2 gap-2">
            {categoriesList.map(cat => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2.5 border rounded-xs font-mono text-xs transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] text-left cursor-pointer",
                    isSelected
                      ? "bg-primary/10 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.12)] font-semibold"
                      : "border-border/60 hover:border-border text-muted-foreground hover:text-foreground bg-black/10"
                  )}
                >
                  <Icon className="size-4" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
          {categories.length === 0 && (
            <div className="border border-dashed border-border/60 p-3 text-[10px] text-muted-foreground">
              NO_ACTIVE_CATEGORIES_CONFIGURED
            </div>
          )}
        </div>

        {/* Body Textarea */}
        <div className="space-y-2">
          <label className="text-[10px] text-primary/80 font-bold block font-mono">// ENTER_DETAILED_LOG</label>
          <div className="relative bg-black/30 border border-border/70 rounded p-3 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
            <textarea
              required
              rows={6}
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Describe steps to reproduce, errors seen, diagnostics, etc."
              className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 resize-none leading-relaxed"
            />
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            className="flex-1 py-3 bg-primary text-primary-foreground font-bold hover:bg-primary/85 rounded flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.96] cursor-pointer disabled:opacity-50 text-xs border border-transparent shadow-[0_0_8px_rgba(245,169,127,0.1)] font-mono"
            disabled={!title.trim() || !body.trim() || !category}
          >
            <HudSend className="size-3.5" />
            <span>SUBMIT_TICKET_STREAM</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function RouteComponent() {
  const { session } = Route.useRouteContext();
  const userEmail = session.data?.user.email || "anonymous@student.junia.com";
  const userName = session.data?.user.name || "Anonymous Student";

  const [tickets, setTickets] = useState<Ticket[]>(INITIAL_TICKETS);
  const [activeNav, setActiveNav] = useState<string>("all-tickets");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedTicketId, setSelectedTicketId] = useState<string>("TKT-1089");
  const [commentInput, setCommentInput] = useState<string>("");
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const sessionRole = (session.data?.user as { role?: string } | undefined)?.role;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const activeCategories = categories.filter((category) => category.isActive);

  useEffect(() => {
    const url = new URL("/api/forum/categories", env.VITE_SERVER_URL);
    void fetch(url, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Category request failed");
        return (await response.json()) as { categories: ForumCategory[] };
      })
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
  }, []);
  // Filter logic
  const filteredTickets = useMemo(() => {
    return tickets.filter(ticket => {
      // 1. Core nav filter
      if (activeNav === "my-tickets" && (ticket.authorEmail ?? ticket.author) !== userEmail) {
        return false;
      }
      
      // 2. Category filter
      if (activeCategory && ticket.category !== activeCategory) {
        return false;
      }

      // 3. Status filter
      if (statusFilter !== "ALL" && ticket.status !== statusFilter) {
        return false;
      }

      // 4. Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesId = ticket.id.toLowerCase().includes(query);
        const matchesTitle = ticket.title.toLowerCase().includes(query);
        const matchesBody = ticket.body.toLowerCase().includes(query);
        return matchesId || matchesTitle || matchesBody;
      }

      return true;
    });
  }, [tickets, activeNav, activeCategory, statusFilter, searchQuery, userEmail]);

  // Selected ticket
  const selectedTicket = useMemo(() => {
    return tickets.find(t => t.id === selectedTicketId) || tickets[0] || null;
  }, [tickets, selectedTicketId]);

  // Add comment
  const handleAddComment = (e: React.FormEvent) => {
    if (!commentInput.trim() || !selectedTicket) return;

    const newComment: Comment = {
      id: `c_${Date.now()}`,
      author: "You",
      body: commentInput.trim(),
      createdAt: "Just now",
      isTechnician: false,
    };

    setTickets(prev =>
      prev.map(t => {
        if (t.id === selectedTicket.id) {
          return {
            ...t,
            repliesCount: t.repliesCount + 1,
            comments: [...t.comments, newComment],
          };
        }
        return t;
      })
    );
    setCommentInput("");
  };

  const getStatusBadge = (status: Ticket["status"]) => {
    switch (status) {
      case "OPEN":
        return (
          <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-[#f5a97f]/10 text-[#f5a97f] border border-[#f5a97f]/30">
            [OPEN]
          </span>
        );
      case "IN_PROGRESS":
        return (
          <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-[#b7bdf8]/10 text-[#b7bdf8] border border-[#b7bdf8]/30">
            [IN_PROGRESS]
          </span>
        );
      case "RESOLVED":
        return (
          <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-[#a6da95]/10 text-[#a6da95] border border-[#a6da95]/30">
            [RESOLVED]
          </span>
        );
      case "CLOSED":
        return (
          <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-muted/20 text-muted-foreground border border-muted-foreground/20">
            [CLOSED]
          </span>
        );
    }
  };

  const getCategoryIcon = (category: Ticket["category"]) => {
    switch (category) {
      case "wifi":
        return <HudWifi className="size-3.5 text-[#7dc4e4]" />;
      case "software":
        return <HudCpu className="size-3.5 text-[#c6a0f6]" />;
      case "hardware":
        return <HudLaptop className="size-3.5 text-[#ee99a0]" />;
      case "accounts":
        return <HudKey className="size-3.5 text-[#eed49f]" />;
    }
  };

  return (
    <div className="grid grid-cols-[260px_1fr] h-full overflow-hidden bg-background relative text-foreground font-mono">
      {/* 1. Cyberpunk blueprint background overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />

      {/* 2. Left sidebar panel */}
      <Sidebar 
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
        categories={activeCategories}
        isStaff={isStaff}
      />

      {/* 3. Right multi-pane workspace layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] h-full overflow-hidden relative z-10">
        
        {/* CENTER PANE: Search and Ticket Feed */}
        <div className="flex flex-col h-full border-r border-border overflow-hidden">
          {activeNav === "categories" && isStaff ? (
            <CategoryManagement
              onBack={() => setActiveNav("all-tickets")}
              onCategoriesChange={setCategories}
            />
          ) : activeNav === "new-ticket" ? (
            <NewTicketForm 
              onSubmit={(newTicket) => {
                setTickets(prev => [newTicket, ...prev]);
                setSelectedTicketId(newTicket.id);
                setActiveNav("all-tickets");
              }}
              onCancel={() => setActiveNav("all-tickets")}
              currentUserEmail={userEmail}
              categories={activeCategories}
            />
          ) : (
            <>
              {/* Header Panel Control Area */}
              <div className="p-4 border-b border-border bg-card/15 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted-foreground tracking-wide font-bold">
                    // DATABASE_INSPECT: <span className="text-primary">{filteredTickets.length}</span> TICKETS_FOUND
                  </div>
                  <div className="flex gap-1.5 text-[10px]">
                    {["ALL", "OPEN", "IN_PROGRESS", "RESOLVED"].map(filter => (
                      <button
                        key={filter}
                        onClick={() => setStatusFilter(filter)}
                        className={cn(
                          "px-2 py-1 border rounded-xs transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96]",
                          statusFilter === filter
                            ? "bg-primary/10 border-primary text-primary font-bold shadow-[0_0_6px_rgba(245,169,127,0.1)]"
                            : "border-border/60 hover:border-border text-muted-foreground hover:text-foreground"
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
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="search by id, title or content..."
                    className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/45"
                  />
                  <HudSearch className="size-3.5 text-muted-foreground/60" />
                </div>
              </div>

              {/* Ticket Listing Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {filteredTickets.length > 0 ? (
                  filteredTickets.map(ticket => {
                    const isSelected = selectedTicketId === ticket.id;
                    return (
                      <div
                        key={ticket.id}
                        onClick={() => setSelectedTicketId(ticket.id)}
                        className={cn(
                          "p-4 border rounded bg-card/25 cursor-pointer relative overflow-hidden transition-[border-color,background-color,transform,box-shadow] duration-200 active:scale-[0.985] group",
                          isSelected
                            ? "border-primary/70 bg-primary/[0.03] shadow-[0_0_12px_rgba(245,169,127,0.08)]"
                            : "border-border/60 hover:border-primary/40 hover:bg-muted/15"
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
                            <span className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors duration-150">
                              {ticket.id}
                            </span>
                          </div>
                          {getStatusBadge(ticket.status)}
                        </div>

                        <h3 className={cn(
                          "text-xs font-bold leading-tight mb-2 tracking-tight",
                          isSelected ? "text-primary" : "text-foreground"
                        )}>
                          {ticket.title}
                        </h3>

                        <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed mb-3">
                          {ticket.body}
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
                    <span className="text-xs font-bold text-muted-foreground">// NO_RECORDS_MATCH_THE_QUERY</span>
                    <span className="text-[10px] text-muted-foreground/60 mt-1">Try refining search parameters</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* RIGHT PANE: Details & Conversation Log */}
        <div className="hidden xl:flex flex-col h-full overflow-hidden bg-card/5">
          {selectedTicket ? (
            <div className="flex flex-col h-full overflow-hidden">
              
              {/* Telemetry Header */}
              <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
                <div className="text-xs font-bold text-foreground">
                  // INSPECT_CORE: <span className="text-primary">{selectedTicket.id}</span>
                </div>
                <div className="text-[10px] text-muted-foreground font-mono">
                  [NODE: {selectedTicket.category.toUpperCase()}]
                </div>
              </div>

              {/* Inspector Content */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                
                {/* Meta details dashboard */}
                <div className="p-3 border border-border bg-black/20 rounded font-mono text-[10px] space-y-1.5 relative">
                  <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-border" />
                  <div className="flex justify-between">
                    <span className="text-muted-foreground/60">TICKET_ID:</span>
                    <span className="text-foreground font-bold">{selectedTicket.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground/60">SENDER:</span>
                    <span className="text-foreground truncate max-w-[240px]">{selectedTicket.author}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground/60">ASSIGNEE:</span>
                    <span className={selectedTicket.assigned === "UNASSIGNED" ? "text-primary/75" : "text-[#a6da95]"}>
                      [{selectedTicket.assigned}]
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground/60">TIMESTAMP:</span>
                    <span className="text-foreground">{selectedTicket.createdAt}</span>
                  </div>
                </div>

                {/* Ticket Title & Body */}
                <div className="space-y-2">
                  <h2 className="text-xs font-bold leading-tight text-foreground border-l-2 border-primary pl-2.5">
                    {selectedTicket.title}
                  </h2>
                  <div className="p-3.5 border border-border/60 bg-card/20 rounded leading-relaxed text-xs text-foreground font-sans">
                    {selectedTicket.body}
                  </div>
                </div>

                {/* Response Log Feed */}
                <div className="space-y-3">
                  <div className="text-[10px] font-bold text-muted-foreground tracking-wide border-b border-border/40 pb-1 flex items-center justify-between">
                    <span>// COMMENT_LOGS ({selectedTicket.comments.length})</span>
                    <span className="text-[8px] text-muted-foreground/60">[TUNNEL_ESTABLISHED]</span>
                  </div>

                  <div className="space-y-3">
                    {selectedTicket.comments.length > 0 ? (
                      selectedTicket.comments.map(comment => (
                        <div
                          key={comment.id}
                          className={cn(
                            "p-3 rounded border text-[11px] leading-relaxed font-sans",
                            comment.isTechnician
                              ? "bg-primary/[0.02] border-primary/30 ml-4 relative"
                              : "bg-black/10 border-border/50 mr-4"
                          )}
                        >
                          {comment.isTechnician && (
                            <div className="absolute top-2 right-2 flex items-center gap-1 font-mono text-[8px] text-[#a6da95] font-bold border border-[#a6da95]/30 px-1 py-0.5 rounded-xs">
                              [TECH]
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground mb-1.5">
                            <span className="font-semibold text-foreground truncate max-w-[150px]">
                              {comment.author}
                            </span>
                            <span>•</span>
                            <span>{comment.createdAt}</span>
                          </div>
                          <div className="text-foreground font-sans">{comment.body}</div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 border border-dashed border-border/30 rounded text-center font-mono text-[10px] text-muted-foreground/60">
                        No responses logged on this pipeline
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Add Comment Input Console */}
              <div className="p-4 border-t border-border bg-card/15">
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <div className="flex-1 relative flex items-center bg-black/40 border border-border/60 rounded px-2.5 py-1.5 focus-within:border-primary/50 transition-colors">
                    <input
                      type="text"
                      value={commentInput}
                      onChange={e => setCommentInput(e.target.value)}
                      placeholder="Input message stream..."
                      className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 py-0.5"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 bg-primary text-primary-foreground hover:bg-primary/85 rounded flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-[0.96] cursor-pointer disabled:opacity-50"
                    disabled={!commentInput.trim()}
                  >
                    <HudSend className="size-3.5" />
                  </button>
                </form>
              </div>

            </div>
          ) : (
            <div className="h-full flex items-center justify-center p-6 text-center">
              <div className="text-muted-foreground/50 font-mono text-xs">
                // SELECT_ACTIVE_NODE_TO_INSPECT
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
