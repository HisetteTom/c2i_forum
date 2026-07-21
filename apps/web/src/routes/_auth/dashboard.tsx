import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Sidebar from "@/components/sidebar";
import CategoryManagement, { type ForumCategory } from "@/components/category-management";
import { AdminUserManagement } from "@/components/admin-user-management";
import { cn } from "@c2i_forum/ui/lib/utils";
import { env } from "@c2i_forum/env/web";
import {
  HudSearch,
  HudMessage,
  HudUser,
  HudClock,
  HudTerminal,
  HudWifi,
  HudCpu,
  HudLaptop,
  HudKey,
  HudSend,
} from "@/components/hud-icons";
import { MarkdownEditor, MarkdownViewer } from "@/components/markdown-editor";
import { ModerationQueue } from "@/components/moderation-queue";

export const Route = createFileRoute("/_auth/dashboard")({
  component: RouteComponent,
});

interface Comment {
  id: string;
  author: { name: string; role: string };
  body: string;
  createdAt: string;
  moderationStatus?: string;
  moderationMessage?: string | null;
  updatedAt: string;
  isSolution: boolean;
  isRedacted: boolean;
  isAuthor: boolean;
  images?: Array<{ id: string; url: string }>;
}
interface StatusHistoryEntry {
  id: string;
  fromStatus: Ticket["status"] | null;
  toStatus: Ticket["status"];
  createdAt: string;
  changedBy: { id: string; name: string; role: string };
}

interface Ticket {
  id: string;
  title: string;
  body: string;
  category: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
  };
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  author: { name: string; role: string };
  isAuthor?: boolean;
  repliesCount: number;
  moderationStatus?: string;
  moderationMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  comments: Comment[];
  images: Array<{ id: string; url: string; mimeType: string; width: number; height: number }>;
  contentReferences: string[];
}

type TicketListResponse = {
  tickets: Ticket[];
  nextCursor: string | null;
};

function buildTicketListUrl({
  activeNav,
  activeCategory,
  searchQuery,
  statusFilter,
  cursor,
}: {
  activeNav: string;
  activeCategory: string | null;
  searchQuery: string;
  statusFilter: string;
  cursor?: string;
}) {
  const url = new URL("/api/tickets", env.VITE_SERVER_URL);
  if (activeNav === "archives") {
    url.searchParams.set("status", "CLOSED");
  } else if (statusFilter !== "ALL") {
    url.searchParams.set("status", statusFilter);
  }
  if (activeNav === "my-tickets") url.searchParams.set("mine", "true");
  if (activeCategory) url.searchParams.set("category", activeCategory);
  if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim());
  if (cursor) url.searchParams.set("cursor", cursor);
  return url;
}

function compactTicketId(id: string) {
  return `TKT-${id.slice(0, 8).toUpperCase()}`;
}

function formatTicketDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
function getAuditLabels() {
  const language = typeof navigator === "undefined" ? "en" : navigator.language.toLowerCase();
  return language.startsWith("fr")
    ? { title: "// HISTORIQUE_DES_STATUTS", created: "CRÉÉ" }
    : { title: "// STATUS_AUDIT_TRAIL", created: "CREATED" };
}
const ticketDraftStorageKeyPrefix = "c2i-forum:new-ticket-draft";
type TicketDraft = {
  title: string;
  body: string;
  categorySlug: string;
};
const emptyTicketDraft: TicketDraft = { title: "", body: "", categorySlug: "" };

function readTicketDraft(storageKey: string): TicketDraft {
  if (typeof localStorage === "undefined") return { ...emptyTicketDraft };
  try {
    const rawDraft = localStorage.getItem(storageKey);
    if (!rawDraft) return { ...emptyTicketDraft };
    const draft = JSON.parse(rawDraft) as {
      title?: unknown;
      body?: unknown;
      categorySlug?: unknown;
    };
    return {
      title: typeof draft.title === "string" ? draft.title : "",
      body: typeof draft.body === "string" ? draft.body : "",
      categorySlug: typeof draft.categorySlug === "string" ? draft.categorySlug : "",
    };
  } catch {
    return { ...emptyTicketDraft };
  }
}

function ticketDraftStorageKey(userId: string) {
  return `${ticketDraftStorageKeyPrefix}:${userId}`;
}
const maxImageBytes = 10 * 1024 * 1024;

async function uploadForumImage(file: File) {
  if (file.size > maxImageBytes) throw new Error("IMAGE_TOO_LARGE");
  const authorizationResponse = await fetch(new URL("/api/images/authorize", env.VITE_SERVER_URL), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });
  if (!authorizationResponse.ok) throw new Error("IMAGE_AUTHORIZE_FAILED");
  const authorization = (await authorizationResponse.json()) as {
    image: { id: string };
    upload: { url: string; method: "PUT"; headers: Record<string, string> };
  };
  const uploadResponse = await fetch(authorization.upload.url, {
    method: authorization.upload.method,
    headers: authorization.upload.headers,
    body: file,
  });
  if (!uploadResponse.ok) throw new Error("IMAGE_UPLOAD_FAILED");
  const completionResponse = await fetch(
    new URL(`/api/images/${authorization.image.id}/complete`, env.VITE_SERVER_URL),
    { method: "POST", credentials: "include" },
  );
  if (!completionResponse.ok) throw new Error("IMAGE_VALIDATE_FAILED");
  return `attachment://${authorization.image.id}`;
}

function NewTicketForm({
  categories,
  draftStorageKey,
  onCancel,
  onCreated,
}: {
  categories: ForumCategory[];
  draftStorageKey: string;
  onCancel: () => void;
  onCreated: (ticketId: string) => void;
}) {
  const [draft, setDraft] = useState(() => readTicketDraft(draftStorageKey));
  const [canPersistDraft, setCanPersistDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCanPersistDraft(true);
  }, []);

  useEffect(() => {
    if (!canPersistDraft) return;
    localStorage.setItem(draftStorageKey, JSON.stringify(draft));
  }, [draft, draftStorageKey, canPersistDraft]);

  useEffect(() => {
    if (draft.categorySlug || !categories[0]) return;
    setDraft((current) => ({ ...current, categorySlug: categories[0].slug }));
  }, [categories, draft.categorySlug]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch(new URL("/api/tickets", env.VITE_SERVER_URL), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!response.ok) {
        setError(response.status === 409 ? "CATEGORY_ARCHIVED" : "TICKET_CREATE_FAILED");
        return;
      }
      const body = (await response.json()) as { ticket: { id: string } };
      localStorage.removeItem(draftStorageKey);
      setDraft({ ...emptyTicketDraft });
      onCreated(body.ticket.id);
    } catch {
      setError("TICKET_CREATE_FAILED");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-card/5">
      <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
        <span className="text-xs font-bold text-foreground tracking-wide font-mono">
          // INITIALIZE_NEW_TICKET_SEQUENCE
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-[10px] text-muted-foreground hover:text-primary transition-[border-color,color,transform] border border-border/40 hover:border-primary/40 px-2 py-0.5 rounded-xs active:scale-95 cursor-pointer font-mono"
        >
          [ABORT_SEQUENCE]
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
        <div className="space-y-2">
          <label
            htmlFor="ticket-title"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            // ENTER_TICKET_TITLE
          </label>
          <input
            id="ticket-title"
            required
            maxLength={160}
            value={draft.title}
            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
            placeholder="Descriptive summary of the issue..."
            className="w-full bg-black/30 border border-border/70 rounded px-3 py-2.5 outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 focus:border-primary/50"
          />
          <div className="text-right text-[9px] text-muted-foreground/60">
            {draft.title.length}/160
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ticket-category"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            // SELECT_SYSTEM_DOMAIN
          </label>
          <select
            id="ticket-category"
            required
            value={draft.categorySlug}
            onChange={(event) =>
              setDraft((current) => ({ ...current, categorySlug: event.target.value }))
            }
            className="w-full bg-black/30 border border-border/70 rounded px-3 py-2.5 outline-none font-mono text-xs text-foreground focus:border-primary/50"
          >
            <option value="" disabled>
              SELECT_ACTIVE_CATEGORY
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
          {categories.length === 0 && (
            <div className="border border-dashed border-border/60 p-3 text-[10px] text-muted-foreground">
              NO_ACTIVE_CATEGORIES_CONFIGURED
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ticket-body"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            // ENTER_DETAILED_LOG
          </label>
          <MarkdownEditor
            id="ticket-body"
            value={draft.body}
            onChange={(body) => setDraft((current) => ({ ...current, body }))}
            placeholder="Describe steps to reproduce, errors seen, diagnostics, etc."
            disabled={isSubmitting}
            uploadImage={uploadForumImage}
            onUploadError={setError}
            minHeight="min-h-56"
          />
          <div className="text-right text-[9px] text-muted-foreground/60">
            {draft.body.length}/20,000
          </div>
        </div>

        {error && (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-[10px] text-destructive font-mono">
            // {error}
          </div>
        )}

        <button
          type="submit"
          disabled={
            isSubmitting || !draft.title.trim() || !draft.body.trim() || !draft.categorySlug
          }
          className="w-full py-3 bg-primary text-primary-foreground font-bold hover:bg-primary/85 rounded flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.96] cursor-pointer disabled:opacity-50 text-xs border border-transparent shadow-[0_0_8px_rgba(245,169,127,0.1)] font-mono"
        >
          <HudSend className="size-3.5" />
          <span>{isSubmitting ? "TRANSMITTING_TICKET..." : "SUBMIT_TICKET_STREAM"}</span>
        </button>
      </form>
    </div>
  );
}
function RouteComponent() {
  const { session } = Route.useRouteContext();

  const sessionRole = (session.data?.user as { role?: string } | undefined)?.role;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [activeNav, setActiveNav] = useState<string>("all-tickets");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const ticketQueryKey = [activeNav, activeCategory ?? "", searchQuery.trim(), statusFilter].join(
    "\u0000",
  );
  const [statusHistory, setStatusHistory] = useState<StatusHistoryEntry[]>([]);
  const ticketQueryGenerationRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [paginationError, setPaginationError] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [isReplying, setIsReplying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const availableStatusTransitions: Record<Ticket["status"], Ticket["status"][]> = {
    OPEN: ["IN_PROGRESS"],
    IN_PROGRESS: ["RESOLVED"],
    RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
    CLOSED: ["OPEN", "IN_PROGRESS"],
  };
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const activeCategories = categories.filter((category) => category.isActive);

  const loadMoreTickets = async () => {
    if (!nextCursor || isLoadingMore) return;

    const queryGeneration = ticketQueryGenerationRef.current;
    setIsLoadingMore(true);
    setPaginationError(null);
    try {
      const response = await fetch(
        buildTicketListUrl({
          activeNav,
          activeCategory,
          searchQuery,
          statusFilter,
          cursor: nextCursor,
        }),
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Ticket request failed");
      const body = (await response.json()) as TicketListResponse;
      if (ticketQueryGenerationRef.current !== queryGeneration) return;
      setTickets((current) => [...current, ...body.tickets]);
      setNextCursor(body.nextCursor);
    } catch {
      if (ticketQueryGenerationRef.current === queryGeneration) {
        setPaginationError("NEXT_PAGE_UNAVAILABLE");
      }
    } finally {
      if (ticketQueryGenerationRef.current === queryGeneration) {
        setIsLoadingMore(false);
      }
    }
  };
  useEffect(() => {
    const queryGeneration = ticketQueryGenerationRef.current + 1;
    ticketQueryGenerationRef.current = queryGeneration;
    const controller = new AbortController();
    const url = buildTicketListUrl({
      activeNav,
      activeCategory,
      searchQuery,
      statusFilter,
    });

    setIsLoading(true);
    setError(null);
    setPaginationError(null);
    setNextCursor(null);
    setIsLoadingMore(false);
    void fetch(url, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Ticket request failed");
        return (await response.json()) as TicketListResponse;
      })
      .then((body) => {
        if (ticketQueryGenerationRef.current !== queryGeneration) return;
        setTickets(body.tickets);
        setNextCursor(body.nextCursor);
        setSelectedTicketId((current) =>
          current && body.tickets.some((ticket) => ticket.id === current)
            ? current
            : (body.tickets[0]?.id ?? null),
        );
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (ticketQueryGenerationRef.current !== queryGeneration) return;
        setTickets([]);
        setNextCursor(null);
        setSelectedTicketId(null);
        setError("TICKET_FEED_UNAVAILABLE");
      })
      .finally(() => {
        if (!controller.signal.aborted && ticketQueryGenerationRef.current === queryGeneration) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeNav, activeCategory, searchQuery, statusFilter, ticketQueryKey]);

  useEffect(() => {
    const url = new URL("/api/forum/categories", env.VITE_SERVER_URL);
    void fetch(url, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Category request failed");
        const body = (await response.json()) as { categories: ForumCategory[] };
        return body.categories;
      })
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const loadStatusHistory = async (ticketId: string, signal?: AbortSignal) => {
    if (!isStaff) return [];
    const response = await fetch(
      new URL(`/api/tickets/${ticketId}/status-history`, env.VITE_SERVER_URL),
      { credentials: "include", signal },
    );
    if (!response.ok) throw new Error("Status history request failed");
    const body = (await response.json()) as { history: StatusHistoryEntry[] };
    return body.history;
  };

  useEffect(() => {
    if (!selectedTicketId) {
      setSelectedTicket(null);
      setStatusHistory([]);
      return;
    }
    const controller = new AbortController();
    const ticketRequest = fetch(new URL(`/api/tickets/${selectedTicketId}`, env.VITE_SERVER_URL), {
      credentials: "include",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Ticket detail request failed");
      const body = (await response.json()) as { ticket: Ticket };
      return body.ticket;
    });
    void Promise.all([ticketRequest, loadStatusHistory(selectedTicketId, controller.signal)])
      .then(([ticket, history]) => {
        setSelectedTicket(ticket);
        setStatusHistory(history);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setSelectedTicket(null);
        setStatusHistory([]);
      });

    return () => controller.abort();
  }, [selectedTicketId, isStaff]);

  const refreshTicket = async (ticketId: string) => {
    const [response, history] = await Promise.all([
      fetch(new URL(`/api/tickets/${ticketId}`, env.VITE_SERVER_URL), {
        credentials: "include",
      }),
      loadStatusHistory(ticketId),
    ]);
    if (!response.ok) throw new Error("Ticket detail request failed");
    const body = (await response.json()) as { ticket: Ticket };
    setSelectedTicket(body.ticket);
    setStatusHistory(history);
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === ticketId
          ? {
              ...ticket,
              status: body.ticket.status,
              updatedAt: body.ticket.updatedAt,
              repliesCount: body.ticket.repliesCount,
            }
          : ticket,
      ),
    );
  };

  const handleReplySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !replyBody.trim() || isReplying) return;
    setIsReplying(true);
    setActionError(null);
    try {
      const response = await fetch(
        new URL(`/api/tickets/${selectedTicket.id}/comments`, env.VITE_SERVER_URL),
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body: replyBody }),
        },
      );
      if (!response.ok) throw new Error("COMMENT_CREATE_FAILED");
      setReplyBody("");
      await refreshTicket(selectedTicket.id);
    } catch {
      setActionError("COMMENT_CREATE_FAILED");
    } finally {
      setIsReplying(false);
    }
  };

  const runTicketAction = async (path: string, init?: RequestInit) => {
    if (!selectedTicket) return false;
    setActionError(null);
    try {
      const response = await fetch(new URL(path, env.VITE_SERVER_URL), {
        ...init,
        credentials: "include",
        headers: { "content-type": "application/json", ...init?.headers },
      });
      if (!response.ok) throw new Error("TICKET_ACTION_FAILED");
      await refreshTicket(selectedTicket.id);
      return true;
    } catch {
      setActionError("TICKET_ACTION_FAILED");
      return false;
    }
  };

  const handleCommentEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !editingCommentId || !editingCommentBody.trim()) return;
    const updated = await runTicketAction(
      `/api/tickets/${selectedTicket.id}/comments/${editingCommentId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ body: editingCommentBody }),
      },
    );
    if (updated) {
      setEditingCommentId(null);
      setEditingCommentBody("");
    }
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
    switch (category.slug) {
      case "wifi":
        return <HudWifi className="size-3.5 text-[#7dc4e4]" />;
      case "software":
        return <HudCpu className="size-3.5 text-[#c6a0f6]" />;
      case "hardware":
        return <HudLaptop className="size-3.5 text-[#ee99a0]" />;
      case "accounts":
        return <HudKey className="size-3.5 text-[#eed49f]" />;
      default:
        return <HudTerminal className="size-3.5 text-muted-foreground" />;
    }
  };

  const selectedImageUrls = Object.fromEntries(
    (selectedTicket?.images ?? []).map((image) => [image.id, image.url]),
  );
  const hasActiveSolution = selectedTicket?.comments.some((comment) => comment.isSolution) ?? false;
  const auditLabels = getAuditLabels();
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
        isAdmin={sessionRole === "ADMIN"}
      />

      {/* 3. Right multi-pane workspace layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] h-full overflow-hidden relative z-10">
        {/* CENTER PANE: Search and Ticket Feed */}
        <div className="flex flex-col h-full border-r border-border overflow-hidden">
          {activeNav === "user-management" && sessionRole === "ADMIN" ? (
            <AdminUserManagement onBack={() => setActiveNav("all-tickets")} />
          ) : activeNav === "categories" && isStaff ? (
            <CategoryManagement
              onBack={() => setActiveNav("all-tickets")}
              onCategoriesChange={setCategories}
            />
          ) : activeNav === "moderation" && sessionRole === "ADMIN" ? (
            <ModerationQueue onBack={() => setActiveNav("all-tickets")} />
          ) : activeNav === "new-ticket" ? (
            <NewTicketForm
              categories={activeCategories}
              draftStorageKey={ticketDraftStorageKey(session.data?.user.id ?? "anonymous")}
              onCancel={() => setActiveNav("all-tickets")}
              onCreated={(ticketId) => {
                setActiveNav("all-tickets");
                setActiveCategory(null);
                setSearchQuery("");
                setStatusFilter("ALL");
                setSelectedTicketId(ticketId);
              }}
            />
          ) : (
            <>
              {/* Header Panel Control Area */}
              <div className="p-4 border-b border-border bg-card/15 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted-foreground tracking-wide font-bold">
                    // DATABASE_INSPECT: <span className="text-primary">{tickets.length}</span>{" "}
                    TICKETS_FOUND
                  </div>
                  <div className="flex gap-1.5 text-[10px]">
                    {(activeNav === "archives"
                      ? ["CLOSED"]
                      : ["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]
                    ).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setStatusFilter(filter)}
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
                    onChange={(e) => setSearchQuery(e.target.value)}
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
                          onClick={() => setSelectedTicketId(ticket.id)}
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
                        onClick={() => void loadMoreTickets()}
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
                  [NODE: {selectedTicket.category.slug.toUpperCase()}]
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
                    <span className="text-foreground truncate max-w-[240px]">
                      {selectedTicket.author.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground/60">TIMESTAMP:</span>
                    <span className="text-foreground">
                      {formatTicketDate(selectedTicket.createdAt)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between border border-border/60 bg-black/20 rounded p-3 font-mono text-[10px]">
                  <span className="text-muted-foreground/60">STATUS:</span>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(selectedTicket.status)}
                    {isStaff && (
                      <select
                        aria-label="Change ticket status"
                        value=""
                        onChange={(event) =>
                          void runTicketAction(`/api/tickets/${selectedTicket.id}/status`, {
                            method: "POST",
                            body: JSON.stringify({ status: event.target.value }),
                          })
                        }
                        className="border border-border/60 bg-black/40 px-1.5 py-1 text-[9px] text-foreground"
                      >
                        <option value="" disabled>
                          TRANSITION
                        </option>
                        {availableStatusTransitions[selectedTicket.status].map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                {actionError && (
                  <div className="border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-destructive font-mono">
                    // {actionError}
                  </div>
                )}
                {isStaff && statusHistory.length > 0 && (
                  <div className="space-y-2 border border-border/60 bg-black/15 p-3 font-mono text-[9px]">
                    <div className="border-b border-border/40 pb-1 font-bold text-muted-foreground">
                      {auditLabels.title}
                    </div>
                    {statusHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="grid grid-cols-[1fr_auto] gap-2 text-muted-foreground"
                      >
                        <span>
                          {entry.fromStatus ?? auditLabels.created} → {entry.toStatus} //{" "}
                          {entry.changedBy.name}
                        </span>
                        <time dateTime={entry.createdAt} className="text-muted-foreground/60">
                          {formatTicketDate(entry.createdAt)}
                        </time>
                      </div>
                    ))}
                  </div>
                )}
                {selectedTicket.moderationMessage && (
                  <div className="border border-primary/40 bg-primary/5 p-2 font-mono text-[10px] text-primary">
                    // {selectedTicket.moderationMessage}
                  </div>
                )}

                {/* Ticket Title & Body */}
                <div className="space-y-2">
                  <h2 className="text-xs font-bold leading-tight text-foreground border-l-2 border-primary pl-2.5">
                    {selectedTicket.title}
                  </h2>
                  <div className="rounded border border-border/60 bg-card/20 p-3.5">
                    <MarkdownViewer value={selectedTicket.body} imageUrls={selectedImageUrls} />
                  </div>
                </div>

                {/* Response Log Feed */}
                <div className="space-y-3">
                  <div className="text-[10px] font-bold text-muted-foreground tracking-wide border-b border-border/40 pb-1 flex items-center justify-between">
                    <span>// COMMENT_LOGS ({selectedTicket.comments.length})</span>
                    <span className="text-[8px] text-muted-foreground/60">
                      [TUNNEL_ESTABLISHED]
                    </span>
                  </div>

                  <div className="space-y-3">
                    {selectedTicket.comments.length > 0 ? (
                      selectedTicket.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className={cn(
                            "p-3 rounded border text-[11px] leading-relaxed font-sans",
                            comment.author.role === "TECHNICIAN" || comment.author.role === "ADMIN"
                              ? "bg-primary/[0.02] border-primary/30 ml-4 relative"
                              : "bg-black/10 border-border/50 mr-4",
                          )}
                        >
                          {(comment.author.role === "TECHNICIAN" ||
                            comment.author.role === "ADMIN") && (
                            <div className="absolute top-2 right-2 flex items-center gap-1 font-mono text-[8px] text-[#a6da95] font-bold border border-[#a6da95]/30 px-1 py-0.5 rounded-xs">
                              [TECH]
                            </div>
                          )}
                          {comment.isSolution && (
                            <div className="mb-2 flex items-center justify-between border border-[#a6da95]/30 bg-[#a6da95]/5 px-2 py-1 font-mono text-[9px] text-[#a6da95]">
                              <span>[SOLUTION_CONFIRMED]</span>
                              {selectedTicket.isAuthor && selectedTicket.status !== "CLOSED" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runTicketAction(
                                      `/api/tickets/${selectedTicket.id}/solution`,
                                      { method: "DELETE" },
                                    )
                                  }
                                  className="text-[8px] hover:text-foreground"
                                >
                                  CLEAR
                                </button>
                              )}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground mb-1.5">
                            <span className="font-semibold text-foreground truncate max-w-[150px]">
                              {comment.author.name}
                            </span>
                            <span>•</span>
                            <span>{formatTicketDate(comment.createdAt)}</span>
                          </div>
                          <MarkdownViewer
                            value={comment.body}
                            className={comment.isRedacted ? "italic text-muted-foreground" : ""}
                            imageUrls={Object.fromEntries(
                              (comment.images ?? []).map((image) => [image.id, image.url]),
                            )}
                          />
                          {comment.moderationMessage && (
                            <div className="mt-2 border border-primary/40 bg-primary/5 p-2 font-mono text-[9px] text-primary">
                              // {comment.moderationMessage}
                            </div>
                          )}
                          {editingCommentId === comment.id ? (
                            <form
                              onSubmit={handleCommentEditSubmit}
                              className="mt-3 space-y-2 border-t border-border/30 pt-2"
                            >
                              <MarkdownEditor
                                id={`edit-comment-${comment.id}`}
                                value={editingCommentBody}
                                onChange={setEditingCommentBody}
                                placeholder="Correct this Markdown response..."
                                disabled={false}
                                uploadImage={uploadForumImage}
                                onUploadError={setActionError}
                                minHeight="min-h-24"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  disabled={!editingCommentBody.trim()}
                                  className="border border-primary/50 px-2 py-1 font-mono text-[8px] text-primary disabled:opacity-50"
                                >
                                  SAVE_EDIT
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(null);
                                    setEditingCommentBody("");
                                  }}
                                  className="border border-border/60 px-2 py-1 font-mono text-[8px] text-muted-foreground"
                                >
                                  CANCEL
                                </button>
                              </div>
                            </form>
                          ) : (
                            comment.isAuthor &&
                            selectedTicket.status !== "CLOSED" &&
                            !comment.isSolution &&
                            !comment.isRedacted && (
                              <div className="mt-2 flex gap-2 font-mono text-[8px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(comment.id);
                                    setEditingCommentBody(comment.body);
                                  }}
                                  className="border border-border/60 px-2 py-1 text-muted-foreground hover:border-primary/50 hover:text-primary"
                                >
                                  EDIT
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runTicketAction(
                                      `/api/tickets/${selectedTicket.id}/comments/${comment.id}`,
                                      { method: "DELETE" },
                                    )
                                  }
                                  className="border border-destructive/40 px-2 py-1 text-destructive hover:bg-destructive/10"
                                >
                                  REDACT
                                </button>
                              </div>
                            )
                          )}
                          {selectedTicket.isAuthor &&
                            (selectedTicket.status === "OPEN" ||
                              selectedTicket.status === "IN_PROGRESS" ||
                              (selectedTicket.status === "RESOLVED" && hasActiveSolution)) &&
                            !comment.isSolution &&
                            !comment.isRedacted && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runTicketAction(
                                    `/api/tickets/${selectedTicket.id}/solution`,
                                    {
                                      method: "POST",
                                      body: JSON.stringify({ commentId: comment.id }),
                                    },
                                  )
                                }
                                className="mt-2 border border-[#a6da95]/30 px-2 py-1 font-mono text-[8px] text-[#a6da95] hover:bg-[#a6da95]/10"
                              >
                                {selectedTicket.status === "RESOLVED"
                                  ? "REPLACE_SOLUTION"
                                  : "MARK_AS_SOLUTION"}
                              </button>
                            )}
                        </div>
                      ))
                    ) : (
                      <div className="p-4 border border-dashed border-border/30 rounded text-center font-mono text-[10px] text-muted-foreground/60">
                        No responses logged on this pipeline
                      </div>
                    )}
                  </div>
                </div>
                {selectedTicket.status === "CLOSED" ? (
                  <div className="border border-dashed border-border/40 p-3 text-center font-mono text-[10px] text-muted-foreground">
                    // CLOSED_TICKET_READ_ONLY
                  </div>
                ) : (
                  <form
                    onSubmit={handleReplySubmit}
                    className="space-y-2 border-t border-border/40 pt-3"
                  >
                    <label
                      htmlFor="ticket-reply"
                      className="text-[10px] font-mono font-bold text-primary/80"
                    >
                      // TRANSMIT_REPLY
                    </label>
                    <MarkdownEditor
                      id="ticket-reply"
                      value={replyBody}
                      onChange={setReplyBody}
                      placeholder="Add a response to this support thread..."
                      disabled={isReplying}
                      uploadImage={uploadForumImage}
                      onUploadError={setActionError}
                      minHeight="min-h-28"
                    />
                    <button
                      type="submit"
                      disabled={isReplying || !replyBody.trim()}
                      className="w-full border border-primary/50 bg-primary/10 px-3 py-2 font-mono text-[10px] font-bold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isReplying ? "TRANSMITTING..." : "SEND_REPLY"}
                    </button>
                  </form>
                )}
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
