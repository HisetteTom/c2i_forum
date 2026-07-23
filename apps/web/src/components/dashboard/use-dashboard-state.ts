import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";
import type { ForumCategory } from "@/components/category-management";
import { useSearch } from "@tanstack/react-router";
import { buildTicketListUrl } from "./api";
import type { StatusHistoryEntry, Ticket, TicketListResponse } from "./types";

const AVAILABLE_STATUS_TRANSITIONS: Record<Ticket["status"], Ticket["status"][]> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
};

export function useDashboardState({ sessionRole }: { sessionRole?: string }) {
  const { t } = useI18n();
  const routeSearch = useSearch({ strict: false }) as { nav?: string };
  const searchNav = routeSearch?.nav;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [activeNav, setActiveNav] = useState<string>(() => searchNav || "all-tickets");

  useEffect(() => {
    if (searchNav && searchNav !== activeNav) {
      setActiveNav(searchNav);
      setSelectedTicketId(null);
    }
  }, [searchNav, activeNav]);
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
  const availableStatusTransitions = AVAILABLE_STATUS_TRANSITIONS;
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
      if (ticketQueryGenerationRef.current === queryGeneration) {
        logTelemetry(`TICKETS: FETCH_NEXT (${body.tickets.length} items)`);
        setTickets((current) => [...current, ...body.tickets]);
        setNextCursor(body.nextCursor);
      }
    } catch {
      if (ticketQueryGenerationRef.current === queryGeneration) {
        setPaginationError("NEXT_PAGE_UNAVAILABLE");
      }
    } finally {
      setIsLoadingMore(false);
    }
  };
  useEffect(() => {
    let active = true;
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
    async function loadTickets() {
      try {
        const response = await fetch(url, { credentials: "include", signal: controller.signal });
        if (!response.ok) throw new Error("Ticket request failed");
        const body = (await response.json()) as TicketListResponse;
        if (!active || ticketQueryGenerationRef.current !== queryGeneration) return;
        logTelemetry(`QUERY: ${activeNav.toUpperCase()} (${body.tickets.length} records)`);
        setTickets(body.tickets);
        setNextCursor(body.nextCursor);
        setSelectedTicketId((current) =>
          current && body.tickets.some((ticket) => ticket.id === current) ? current : null,
        );
      } catch (requestError: unknown) {
        if (!active) return;
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (ticketQueryGenerationRef.current !== queryGeneration) return;
        setTickets([]);
        setNextCursor(null);
        setSelectedTicketId(null);
        setError("TICKET_FEED_UNAVAILABLE");
      } finally {
        if (active && ticketQueryGenerationRef.current === queryGeneration) {
          setIsLoading(false);
        }
      }
    }

    void loadTickets();
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeNav, activeCategory, searchQuery, statusFilter, ticketQueryKey]);

  useEffect(() => {
    let active = true;
    const url = new URL("/api/forum/categories", env.VITE_SERVER_URL);
    async function loadCategories() {
      try {
        const response = await fetch(url, { credentials: "include" });
        if (!response.ok) throw new Error("Category request failed");
        const body = (await response.json()) as { categories: ForumCategory[] };
        if (active) setCategories(body.categories);
      } catch {
        if (active) setCategories([]);
      }
    }
    void loadCategories();
    return () => {
      active = false;
    };
  }, []);

  const loadStatusHistory = useCallback(
    async (ticketId: string, signal?: AbortSignal) => {
      if (!isStaff) return [];
      const response = await fetch(
        new URL(`/api/tickets/${ticketId}/status-history`, env.VITE_SERVER_URL),
        { credentials: "include", signal },
      );
      if (!response.ok) throw new Error("Status history request failed");
      const body = (await response.json()) as { history: StatusHistoryEntry[] };
      return body.history;
    },
    [isStaff],
  );

  useEffect(() => {
    if (!selectedTicketId) {
      setSelectedTicket(null);
      setStatusHistory([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const targetTicketId = selectedTicketId;
    async function loadDetail() {
      try {
        const response = await fetch(
          new URL(`/api/tickets/${targetTicketId}`, env.VITE_SERVER_URL),
          { credentials: "include", signal: controller.signal },
        );
        if (!response.ok) throw new Error("Ticket detail request failed");
        const body = (await response.json()) as { ticket: Ticket };
        const history = await loadStatusHistory(targetTicketId, controller.signal);
        if (active) {
          setSelectedTicket(body.ticket);
          setStatusHistory(history);
        }
      } catch (requestError: unknown) {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (active) {
          setSelectedTicket(null);
          setStatusHistory([]);
        }
      }
    }

    void loadDetail();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedTicketId, isStaff, loadStatusHistory]);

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
  const auditLabels = {
    title: t("detail.auditTitle"),
    created: t("common.created"),
  };
  return {
    tickets,
    selectedTicketId,
    setSelectedTicketId,
    selectedTicket,
    activeNav,
    setActiveNav,
    activeCategory,
    setActiveCategory,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    categories,
    setCategories,
    activeCategories,
    isLoading,
    nextCursor,
    isLoadingMore,
    error,
    paginationError,
    statusHistory,
    replyBody,
    setReplyBody,
    isReplying,
    actionError,
    setActionError,
    editingCommentId,
    setEditingCommentId,
    editingCommentBody,
    setEditingCommentBody,
    loadMoreTickets,
    handleReplySubmit,
    runTicketAction,
    handleCommentEditSubmit,
    auditLabels,
    availableStatusTransitions,
    refreshTicket,
  };
}
