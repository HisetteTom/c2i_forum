import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";
import { useSearch } from "@tanstack/react-router";
import {
  buildTicketListUrl,
  forumCategoriesQueryOptions,
  readTicketDetail,
  ticketDetailQueryOptions,
  ticketListQueryOptions,
} from "@/features/dashboard/api";
import type {
  Comment,
  StatusHistoryEntry,
  Ticket,
  TicketListResponse,
  TicketSummary,
} from "./types";

const AVAILABLE_STATUS_TRANSITIONS: Record<Ticket["status"], Ticket["status"][]> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
};

function redirectToSignIn() {
  if (typeof window !== "undefined") window.location.assign("/login");
}

export function useTicketWorkspace({
  sessionRole,
  sessionUserId,
}: {
  sessionRole?: string;
  sessionUserId?: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const routeSearch = useSearch({ strict: false }) as { nav?: string };
  const searchNav = routeSearch?.nav;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const [currentPage, setCurrentPage] = useState(1);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [activeNav, setActiveNav] = useState<string>(() => searchNav || "all-tickets");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryEntry[]>([]);
  const ticketQueryGenerationRef = useRef(0);
  const [paginationError, setPaginationError] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [isReplying, setIsReplying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearchQuery(searchQuery.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);
  const selectNavigation = (nav: string) => {
    setActiveNav(nav);
    setCurrentPage(1);
    setSelectedTicketId(null);
  };
  const selectCategory = (category: string | null) => {
    setActiveCategory(category);
    setCurrentPage(1);
    setSelectedTicketId(null);
  };
  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
  };
  const handleStatusFilterChange = (status: string) => {
    setStatusFilter(status);
    setCurrentPage(1);
  };
  const selectTicket = useCallback((ticketId: string) => setSelectedTicketId(ticketId), []);
  const clearSelection = () => setSelectedTicketId(null);
  const openCreatedTicket = (ticketId: string) => {
    setActiveNav("all-tickets");
    setActiveCategory(null);
    setSearchQuery("");
    setStatusFilter("ALL");
    setCurrentPage(1);
    setSelectedTicketId(ticketId);
    void queryClient.invalidateQueries({ queryKey: ["ticket-list"] });
  };

  const prevSearchNavRef = useRef(searchNav);
  useEffect(() => {
    if (searchNav !== prevSearchNavRef.current) {
      prevSearchNavRef.current = searchNav;
      if (searchNav) {
        setActiveNav(searchNav);
        setCurrentPage(1);
        setSelectedTicketId(null);
      }
    }
  }, [searchNav]);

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

  const ticketQuery = useQuery({
    ...ticketListQueryOptions({
      activeNav,
      activeCategory,
      searchQuery: debouncedSearchQuery,
      statusFilter,
      page: currentPage,
    }),
    placeholderData: (previousData) => previousData,
  });
  const prefetchPage = useCallback(
    (targetPage: number) => {
      const maxPages = ticketQuery.data?.totalPages ?? 1;
      if (targetPage < 1 || targetPage > maxPages) return;
      void queryClient.prefetchQuery(
        ticketListQueryOptions({
          activeNav,
          activeCategory,
          searchQuery: debouncedSearchQuery,
          statusFilter,
          page: targetPage,
        }),
      );
    },
    [
      activeCategory,
      activeNav,
      queryClient,
      debouncedSearchQuery,
      statusFilter,
      ticketQuery.data?.totalPages,
    ],
  );
  const categoryQuery = useQuery(forumCategoriesQueryOptions(isStaff));
  const categories = categoryQuery.data ?? [];
  const activeCategories = categories.filter((category) => category.isActive);
  const isLoading = ticketQuery.isPending;
  const error = ticketQuery.isError ? "TICKET_FEED_UNAVAILABLE" : null;

  useEffect(() => {
    ticketQueryGenerationRef.current += 1;
    setPaginationError(null);
    setNextCursor(null);
    setIsLoadingMore(false);
  }, [activeCategory, activeNav, currentPage, debouncedSearchQuery, statusFilter]);

  useEffect(() => {
    const body = ticketQuery.data;
    if (!body) return;
    logTelemetry(`QUERY: ${activeNav.toUpperCase()} (${body.tickets.length} records)`);
    setTickets(body.tickets);
    setNextCursor(body.nextCursor);
    setPaginationError(null);
    setIsLoadingMore(false);
    setSelectedTicketId((current) => {
      if (!current || body.tickets.some((ticket) => ticket.id === current)) return current;
      return ticketQuery.isFetching ? current : null;
    });
  }, [activeNav, ticketQuery.data, ticketQuery.isFetching]);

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
        const [ticket, history] = await Promise.all([
          queryClient.fetchQuery(ticketDetailQueryOptions(targetTicketId)),
          loadStatusHistory(targetTicketId, controller.signal),
        ]);
        if (active) {
          setSelectedTicket(ticket);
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
  }, [selectedTicketId, isStaff, loadStatusHistory, queryClient]);

  const refreshTicket = async (ticketId: string) => {
    await queryClient.invalidateQueries({ queryKey: ["ticket-detail", ticketId] });
    const [ticketDetail, history] = await Promise.all([
      queryClient.fetchQuery(ticketDetailQueryOptions(ticketId)),
      loadStatusHistory(ticketId),
    ]);
    setSelectedTicket(ticketDetail);
    setStatusHistory(history);
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === ticketId
          ? {
              ...ticket,
              status: ticketDetail.status,
              updatedAt: ticketDetail.updatedAt,
              repliesCount: ticketDetail.repliesCount,
            }
          : ticket,
      ),
    );
    queryClient.setQueriesData<TicketListResponse>({ queryKey: ["ticket-list"] }, (data) => {
      if (!data) return data;
      return {
        ...data,
        tickets: data.tickets.map((ticket) =>
          ticket.id === ticketId
            ? {
                ...ticket,
                status: ticketDetail.status,
                assigneeId: ticketDetail.assigneeId,
                updatedAt: ticketDetail.updatedAt,
                repliesCount: ticketDetail.repliesCount,
              }
            : ticket,
        ),
      };
    });
  };

  const loadMoreComments = async () => {
    if (!selectedTicket?.commentsNextCursor) return;
    setActionError(null);
    try {
      const nextPage = await readTicketDetail(
        selectedTicket.id,
        undefined,
        selectedTicket.commentsNextCursor,
      );
      setSelectedTicket((current) => {
        if (!current || current.id !== nextPage.id) return current;
        const merged = {
          ...current,
          comments: [...current.comments, ...nextPage.comments],
          commentsNextCursor: nextPage.commentsNextCursor,
        };
        queryClient.setQueryData(ticketDetailQueryOptions(current.id).queryKey, merged);
        return merged;
      });
    } catch {
      setActionError("COMMENTS_LOAD_FAILED");
    }
  };

  const handleReplySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !replyBody.trim() || isReplying) return;

    const previousSelectedTicket = selectedTicket;
    const previousTickets = tickets;
    const submittedBody = replyBody;

    const optimisticComment: Comment = {
      id: `temp-${Date.now()}`,
      body: submittedBody,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isSolution: false,
      isRedacted: false,
      isAuthor: true,
      author: { name: "You", role: sessionRole || "STUDENT" },
      images: [],
    };

    setSelectedTicket({
      ...selectedTicket,
      comments: [...selectedTicket.comments, optimisticComment],
      repliesCount: selectedTicket.repliesCount + 1,
    });
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === selectedTicket.id
          ? {
              ...ticket,
              repliesCount: ticket.repliesCount + 1,
              updatedAt: new Date().toISOString(),
            }
          : ticket,
      ),
    );
    setReplyBody("");
    setIsReplying(true);
    setActionError(null);

    try {
      const response = await fetch(
        new URL(`/api/tickets/${selectedTicket.id}/comments`, env.VITE_SERVER_URL),
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body: submittedBody }),
        },
      );
      if (response.status === 401) {
        setSelectedTicket(previousSelectedTicket);
        setTickets(previousTickets);
        setReplyBody(submittedBody);
        redirectToSignIn();
        return;
      }
      if (!response.ok) throw new Error("COMMENT_CREATE_FAILED");
      await refreshTicket(selectedTicket.id);
    } catch {
      setSelectedTicket(previousSelectedTicket);
      setTickets(previousTickets);
      setReplyBody(submittedBody);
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
      if (response.status === 401) {
        redirectToSignIn();
        return false;
      }
      if (!response.ok) throw new Error("TICKET_ACTION_FAILED");
      await refreshTicket(selectedTicket.id);
      return true;
    } catch {
      setActionError("TICKET_ACTION_FAILED");
      return false;
    }
  };

  const changeStatus = async (status: Ticket["status"]) => {
    if (!selectedTicket) return false;
    const previousSelectedTicket = selectedTicket;
    const previousTickets = tickets;

    setSelectedTicket({
      ...selectedTicket,
      status,
      updatedAt: new Date().toISOString(),
    });
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === selectedTicket.id
          ? { ...ticket, status, updatedAt: new Date().toISOString() }
          : ticket,
      ),
    );

    setActionError(null);
    try {
      const response = await fetch(
        new URL(`/api/tickets/${selectedTicket.id}/status`, env.VITE_SERVER_URL),
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (response.status === 401) {
        setSelectedTicket(previousSelectedTicket);
        setTickets(previousTickets);
        redirectToSignIn();
        return false;
      }
      if (!response.ok) throw new Error("TICKET_ACTION_FAILED");
      await refreshTicket(selectedTicket.id);
      return true;
    } catch {
      setSelectedTicket(previousSelectedTicket);
      setTickets(previousTickets);
      setActionError("TICKET_ACTION_FAILED");
      return false;
    }
  };

  const toggleClaim = async () => {
    if (!selectedTicket) return false;
    const previousTicket = selectedTicket;
    const isCurrentlyClaimedBySelf = selectedTicket.assigneeId === sessionUserId;
    setSelectedTicket({
      ...selectedTicket,
      assigneeId: isCurrentlyClaimedBySelf ? null : (sessionUserId ?? null),
    });
    const ok = await runTicketAction(`/api/tickets/${selectedTicket.id}/claim`, { method: "POST" });
    if (!ok) setSelectedTicket(previousTicket);
    return ok;
  };
  const selectSolution = (commentId: string) =>
    runTicketAction(`/api/tickets/${selectedTicket?.id ?? ""}/solution`, {
      method: "POST",
      body: JSON.stringify({ commentId }),
    });
  const clearSolution = () =>
    runTicketAction(`/api/tickets/${selectedTicket?.id ?? ""}/solution`, { method: "DELETE" });
  const deleteComment = (commentId: string) =>
    runTicketAction(`/api/tickets/${selectedTicket?.id ?? ""}/comments/${commentId}`, {
      method: "DELETE",
    });

  const reportTarget = async (input: {
    ticketId?: string;
    commentId?: string;
    reason: string;
    detail?: string;
  }) => {
    setActionError(null);
    try {
      const response = await fetch(new URL("/api/forum/reports", env.VITE_SERVER_URL), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error("REPORT_CREATE_FAILED");
      return true;
    } catch {
      setActionError("REPORT_CREATE_FAILED");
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
    navigation: {
      activeNav,
      activeCategory,
      searchQuery,
      statusFilter,
      categories,
      activeCategories,
      onNavChange: selectNavigation,
      onCategoryChange: selectCategory,
      onSearchChange: handleSearchChange,
      onStatusFilterChange: handleStatusFilterChange,
      openCreatedTicket,
      goToAllTickets: () => selectNavigation("all-tickets"),
      clearSelection,
    },
    feed: {
      tickets,
      selectedTicketId,
      onSelect: selectTicket,
      searchQuery,
      onSearchChange: handleSearchChange,
      statusFilter,
      onStatusFilterChange: handleStatusFilterChange,
      isLoading,
      error,
      paginationError,
      nextCursor,
      isLoadingMore,
      onLoadMore: () => void loadMoreTickets(),
      currentPage,
      totalPages: ticketQuery.data?.totalPages ?? 1,
      totalCount: ticketQuery.data?.totalCount ?? tickets.length,
      onPageChange: (page: number) => {
        setCurrentPage(page);
        setSelectedTicketId(null);
      },
      onPrefetchPage: prefetchPage,
    },
    detail: {
      selectedTicket,
      viewer: {
        isStaff,
        isAdmin: sessionRole === "ADMIN",
        isClaimedByViewer: Boolean(selectedTicket?.assigneeId === sessionUserId),
      },
      statusHistory,
      actionError,
      onActionError: setActionError,
      auditLabels,
      availableStatusTransitions: AVAILABLE_STATUS_TRANSITIONS,
      onChangeStatus: changeStatus,
      onToggleClaim: toggleClaim,
      onSelectSolution: selectSolution,
      onClearSolution: clearSolution,
      onDeleteComment: deleteComment,
      onSubmitCommentEdit: handleCommentEditSubmit,
      editingCommentId,
      editingCommentBody,
      onBeginCommentEdit: (id: string, body: string) => {
        setEditingCommentId(id);
        setEditingCommentBody(body);
      },
      onCancelCommentEdit: () => {
        setEditingCommentId(null);
        setEditingCommentBody("");
      },
      onEditingCommentBodyChange: setEditingCommentBody,
      replyBody,
      onReplyBodyChange: setReplyBody,
      isReplying,
      onSubmitReply: handleReplySubmit,
      onReportTarget: reportTarget,
      onLoadMoreComments: loadMoreComments,
    },
  };
}
