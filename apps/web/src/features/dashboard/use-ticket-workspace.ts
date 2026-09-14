import { startTransition, useCallback, useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  ApiError,
  claimTicket,
  clearSolution,
  createComment,
  createReport,
  deleteComment as apiDeleteComment,
  forumCategoriesQueryOptions,
  readTicketDetail,
  selectSolution,
  statusHistoryQueryOptions,
  ticketDetailQueryOptions,
  ticketListQueryOptions,
  updateComment as apiUpdateComment,
  updateTicketStatus,
} from "@/features/dashboard/api";
import type { Ticket } from "./types";

const AVAILABLE_STATUS_TRANSITIONS = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
} as const satisfies Record<Ticket["status"], readonly Ticket["status"][]>;

type WorkspaceSearch = { nav?: string; ticketId?: string };

export function useTicketWorkspace({
  sessionRole,
  sessionUserId,
}: {
  sessionRole?: string;
  sessionUserId?: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // SAFETY: Dashboard search params optionally contain the active nav tab and ticketId for deep-linking.
  const routeSearch = useSearch({ strict: false }) as WorkspaceSearch;
  const activeNav = routeSearch?.nav || "all-tickets";
  const selectedTicketId = routeSearch?.ticketId || null;

  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const isAdmin = sessionRole === "ADMIN";

  const [currentPage, setCurrentPage] = useState(1);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [replyBody, setReplyBody] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [returnNav, setReturnNav] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearchQuery(searchQuery.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  const selectNavigation = useCallback(
    (nav: string) => {
      startTransition(() => {
        setCurrentPage(1);
      });
      void navigate({
        to: "/dashboard",
        search: { nav },
        replace: true,
      });
    },
    [navigate],
  );

  const selectCategory = useCallback(
    (category: string | null) => {
      startTransition(() => {
        setActiveCategory(category);
        setCurrentPage(1);
      });
      void navigate({
        to: "/dashboard",
        search: (prev: WorkspaceSearch) => {
          const { ticketId: _ticketId, ...next } = prev;
          return next;
        },
        replace: true,
      });
    },
    [navigate],
  );

  const handleSearchChange = useCallback((query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
  }, []);

  const handleStatusFilterChange = useCallback((status: string) => {
    startTransition(() => {
      setStatusFilter(status);
      setCurrentPage(1);
    });
  }, []);

  const selectTicket = useCallback(
    (ticketId: string) => {
      setReturnNav(null);
      void navigate({
        to: "/dashboard",
        search: (prev: WorkspaceSearch) => ({
          ...prev,
          ticketId,
        }),
      });
    },
    [navigate],
  );

  const openNotificationTicket = useCallback(
    (ticketId: string) => {
      setReturnNav("notifications");
      void navigate({
        to: "/dashboard",
        search: (prev: WorkspaceSearch) => ({
          ...prev,
          nav: "notifications",
          ticketId,
        }),
      });
    },
    [navigate],
  );

  const clearSelection = useCallback(() => {
    const targetNav = returnNav || activeNav;
    setReturnNav(null);
    void navigate({
      to: "/dashboard",
      search: (prev: WorkspaceSearch) => {
        const { ticketId: _ticketId, ...next } = prev;
        return { ...next, nav: targetNav };
      },
      replace: true,
    });
  }, [returnNav, activeNav, navigate]);

  const openCreatedTicket = useCallback(
    (ticketId: string) => {
      setReturnNav(null);
      setActiveCategory(null);
      setSearchQuery("");
      setStatusFilter("ALL");
      setCurrentPage(1);
      void navigate({
        to: "/dashboard",
        search: { nav: "all-tickets", ticketId },
      });
      void queryClient.invalidateQueries({ queryKey: ["ticket-list"] });
    },
    [navigate, queryClient],
  );

  const ticketListQuery = useQuery({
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
      const maxPages = ticketListQuery.data?.totalPages ?? 1;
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
      ticketListQuery.data?.totalPages,
    ],
  );

  const categoryQuery = useQuery(forumCategoriesQueryOptions(isStaff));
  const categories = categoryQuery.data ?? [];
  const activeCategories = categories.filter((category) => category.isActive);
  const isLoading = ticketListQuery.isPending;
  const error = ticketListQuery.isError ? "TICKET_FEED_UNAVAILABLE" : null;
  const tickets = ticketListQuery.data?.tickets ?? [];

  useEffect(() => {
    const body = ticketListQuery.data;
    if (!body) return;
    logTelemetry(`QUERY: ${activeNav.toUpperCase()} (${body.tickets.length} records)`);
  }, [activeNav, ticketListQuery.data]);

  const ticketDetailQuery = useQuery(ticketDetailQueryOptions(selectedTicketId));
  const selectedTicket = ticketDetailQuery.data ?? null;

  const statusHistoryQuery = useQuery(statusHistoryQueryOptions(selectedTicketId, isStaff));
  const statusHistory = statusHistoryQuery.data ?? [];

  const invalidateTicketQueries = useCallback(
    async (ticketId: string) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ticket-detail", ticketId] }),
        queryClient.invalidateQueries({ queryKey: ["ticket-list"] }),
        queryClient.invalidateQueries({ queryKey: ["ticket-status-history", ticketId] }),
      ]);
    },
    [queryClient],
  );

  // Shared error handling for ticket mutations: silent on auth expiry (apiFetch redirects).
  const onActionError = (err: Error) => {
    if (err instanceof ApiError && err.status === 401) return;
    setActionError("TICKET_ACTION_FAILED");
  };

  // Runs a mutation with the standard action protocol: clear error, report success.
  const runAction = async (run: () => Promise<object | void>): Promise<boolean> => {
    setActionError(null);
    try {
      await run();
      return true;
    } catch {
      return false;
    }
  };

  const replyMutation = useMutation({
    mutationFn: ({ ticketId, body }: { ticketId: string; body: string }) =>
      createComment(ticketId, body),
    onSuccess: async (_, variables) => {
      await invalidateTicketQueries(variables.ticketId);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) return;
      setActionError("COMMENT_CREATE_FAILED");
    },
  });

  const handleReplySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !replyBody.trim() || replyMutation.isPending) return;

    const submittedBody = replyBody;
    setReplyBody("");
    setActionError(null);

    try {
      await replyMutation.mutateAsync({
        ticketId: selectedTicket.id,
        body: submittedBody,
      });
    } catch {
      setReplyBody(submittedBody);
    }
  };

  const statusMutation = useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: Ticket["status"] }) =>
      updateTicketStatus(ticketId, status),
    onSuccess: async (_, variables) => {
      await invalidateTicketQueries(variables.ticketId);
    },
    onError: onActionError,
  });

  const changeStatus = (status: Ticket["status"]): Promise<boolean> =>
    selectedTicket
      ? runAction(() => statusMutation.mutateAsync({ ticketId: selectedTicket.id, status }))
      : Promise.resolve(false);

  const claimMutation = useMutation({
    mutationFn: (ticketId: string) => claimTicket(ticketId),
    onSuccess: async (_, ticketId) => {
      await invalidateTicketQueries(ticketId);
    },
    onError: onActionError,
  });

  const toggleClaim = (): Promise<boolean> =>
    selectedTicket
      ? runAction(() => claimMutation.mutateAsync(selectedTicket.id))
      : Promise.resolve(false);

  const solutionMutation = useMutation({
    mutationFn: ({ ticketId, commentId }: { ticketId: string; commentId?: string }) =>
      commentId ? selectSolution(ticketId, commentId) : clearSolution(ticketId),
    onSuccess: async (_, variables) => {
      await invalidateTicketQueries(variables.ticketId);
    },
    onError: onActionError,
  });

  const deleteCommentMutation = useMutation({
    mutationFn: ({ ticketId, commentId }: { ticketId: string; commentId: string }) =>
      apiDeleteComment(ticketId, commentId),
    onSuccess: async (_, variables) => {
      await invalidateTicketQueries(variables.ticketId);
    },
    onError: onActionError,
  });

  const editCommentMutation = useMutation({
    mutationFn: ({
      ticketId,
      commentId,
      body,
    }: {
      ticketId: string;
      commentId: string;
      body: string;
    }) => apiUpdateComment(ticketId, commentId, body),
    onSuccess: async (_, variables) => {
      await invalidateTicketQueries(variables.ticketId);
    },
    onError: onActionError,
  });

  const handleCommentEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !editingCommentId || !editingCommentBody.trim()) return;
    try {
      await editCommentMutation.mutateAsync({
        ticketId: selectedTicket.id,
        commentId: editingCommentId,
        body: editingCommentBody,
      });
      setEditingCommentId(null);
      setEditingCommentBody("");
    } catch {
      // Failure is surfaced through editCommentMutation's onError.
    }
  };

  const reportMutation = useMutation({
    mutationFn: (input: {
      ticketId?: string;
      commentId?: string;
      reason: string;
      detail?: string;
    }) => createReport(input),
    onSuccess: async (_, variables) => {
      if (variables.ticketId) {
        await invalidateTicketQueries(variables.ticketId);
      }
      await queryClient.invalidateQueries({ queryKey: ["moderation-reports"] });
    },
    onError: () => {
      setActionError("REPORT_CREATE_FAILED");
    },
  });

  const loadMoreComments = async () => {
    if (!selectedTicket?.commentsNextCursor) return;
    setActionError(null);
    try {
      const nextPage = await readTicketDetail(
        selectedTicket.id,
        undefined,
        selectedTicket.commentsNextCursor,
      );
      queryClient.setQueryData<Ticket>(
        ticketDetailQueryOptions(selectedTicket.id).queryKey,
        (current) => {
          if (!current || current.id !== nextPage.id) return current;
          return {
            ...current,
            comments: [...current.comments, ...nextPage.comments],
            commentsNextCursor: nextPage.commentsNextCursor,
          };
        },
      );
    } catch {
      setActionError("COMMENTS_LOAD_FAILED");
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
      openNotificationTicket,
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
      activeCategory,
      onCategoryChange: selectCategory,
      categories: activeCategories,
      isLoading,
      error,
      currentPage,
      totalPages: ticketListQuery.data?.totalPages ?? 1,
      totalCount: ticketListQuery.data?.totalCount ?? tickets.length,
      onPageChange: (page: number) => {
        setCurrentPage(page);
      },
      onPrefetchPage: prefetchPage,
    },
    detail: {
      selectedTicket,
      viewer: {
        isStaff,
        isAdmin,
        isClaimedByViewer: Boolean(selectedTicket?.assigneeId === sessionUserId),
      },
      statusHistory,
      actionError,
      onActionError: setActionError,
      auditLabels,
      availableStatusTransitions: AVAILABLE_STATUS_TRANSITIONS,
      onChangeStatus: changeStatus,
      onToggleClaim: toggleClaim,
      onSelectSolution: (commentId: string): Promise<boolean> =>
        selectedTicket
          ? runAction(() =>
              solutionMutation.mutateAsync({ ticketId: selectedTicket.id, commentId }),
            )
          : Promise.resolve(false),
      onClearSolution: (): Promise<boolean> =>
        selectedTicket
          ? runAction(() => solutionMutation.mutateAsync({ ticketId: selectedTicket.id }))
          : Promise.resolve(false),
      onDeleteComment: (commentId: string): Promise<boolean> =>
        selectedTicket
          ? runAction(() =>
              deleteCommentMutation.mutateAsync({ ticketId: selectedTicket.id, commentId }),
            )
          : Promise.resolve(false),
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
      isReplying: replyMutation.isPending,
      onSubmitReply: handleReplySubmit,
      onReportTarget: (input: Parameters<typeof reportMutation.mutateAsync>[0]): Promise<boolean> =>
        runAction(() => reportMutation.mutateAsync(input)),
      onLoadMoreComments: loadMoreComments,
    },
  };
}
