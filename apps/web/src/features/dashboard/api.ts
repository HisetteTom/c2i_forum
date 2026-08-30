import { env } from "@c2i_forum/env/web";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { Language } from "@/lib/i18n-core";
import type { Comment, StatusHistoryEntry, Ticket, TicketListResponse } from "./types";

export interface ForumCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  isActive: boolean;
}

export type ForumNotification = {
  id: string;
  ticketId: string;
  type: "TICKET_COMMENTED" | "TICKET_STATUS_CHANGED" | "TICKET_ASSIGNED";
  message: string;
  readAt: string | null;
  createdAt: string;
};

export async function readNotifications(signal?: AbortSignal): Promise<ForumNotification[]> {
  const response = await fetch(new URL("/api/notifications", env.VITE_SERVER_URL), {
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error("Notification request failed");
  // SAFETY: Server notifications endpoint returns { items: ForumNotification[] }.
  return ((await response.json()) as { items: ForumNotification[] }).items;
}

export function notificationsQueryOptions() {
  return queryOptions({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => readNotifications(signal),
    staleTime: 30_000,
  });
}

export async function markNotificationRead(notificationId: string) {
  const response = await fetch(
    new URL(`/api/notifications/${notificationId}/read`, env.VITE_SERVER_URL),
    { method: "PATCH", credentials: "include" },
  );
  if (!response.ok) throw new Error("Notification update failed");
}

export async function markAllNotificationsRead() {
  const response = await fetch(new URL("/api/notifications/read-all", env.VITE_SERVER_URL), {
    method: "PATCH",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Mark all notifications read failed");
}

export async function deleteNotification(notificationId: string) {
  const response = await fetch(
    new URL(`/api/notifications/${notificationId}`, env.VITE_SERVER_URL),
    { method: "DELETE", credentials: "include" },
  );
  if (!response.ok) throw new Error("Notification delete failed");
}

export async function clearReadNotifications(filter: "read" | "all" = "read") {
  const url = new URL("/api/notifications", env.VITE_SERVER_URL);
  url.searchParams.set("filter", filter);
  const response = await fetch(url, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Clear notifications failed");
}

export async function readCategories(includeArchived: boolean): Promise<ForumCategory[]> {
  const url = new URL("/api/forum/categories", env.VITE_SERVER_URL);
  if (includeArchived) url.searchParams.set("includeArchived", "true");

  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("Category request failed");
  // SAFETY: Server categories endpoint returns { categories: ForumCategory[] }.
  const body = (await response.json()) as { categories: ForumCategory[] };
  return body.categories;
}

export function forumCategoriesQueryOptions(includeArchived = false) {
  return queryOptions({
    queryKey: ["forum-categories", includeArchived ? "all" : "active"],
    queryFn: () => readCategories(includeArchived),
    staleTime: 5 * 60 * 1000,
  });
}

export type TicketListParams = {
  activeNav: string;
  activeCategory: string | null;
  searchQuery: string;
  statusFilter: string;
  cursor?: string;
  page?: number;
};

export const defaultTicketListParams: TicketListParams = {
  activeNav: "all-tickets",
  activeCategory: null,
  searchQuery: "",
  statusFilter: "ALL",
  page: 1,
};

export function buildTicketListUrl({
  activeNav,
  activeCategory,
  searchQuery,
  statusFilter,
  cursor,
  page,
}: TicketListParams) {
  const url = new URL("/api/tickets", env.VITE_SERVER_URL);
  if (statusFilter !== "ALL") {
    url.searchParams.set("status", statusFilter);
  }
  if (activeNav === "my-tickets") url.searchParams.set("mine", "true");
  if (activeCategory) url.searchParams.set("category", activeCategory);
  if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim());
  if (cursor) url.searchParams.set("cursor", cursor);
  if (page && page > 1) url.searchParams.set("page", String(page));
  return url;
}

export async function readTicketList(
  params: TicketListParams,
  signal?: AbortSignal,
): Promise<TicketListResponse> {
  const response = await fetch(buildTicketListUrl(params), { credentials: "include", signal });
  if (!response.ok) throw new Error("Ticket request failed");
  // SAFETY: Server ticket list endpoint returns TicketListResponse structure.
  return (await response.json()) as TicketListResponse;
}

export function ticketListQueryOptions(params: TicketListParams) {
  return queryOptions({
    queryKey: [
      "ticket-list",
      params.activeNav,
      params.activeCategory ?? "",
      params.searchQuery.trim(),
      params.statusFilter,
      params.page ?? 1,
    ],
    queryFn: ({ signal }) => readTicketList(params, signal),
    staleTime: 30_000,
  });
}

export async function readTicketDetail(
  ticketId: string,
  signal?: AbortSignal,
  commentsCursor?: string,
): Promise<Ticket> {
  const url = new URL(`/api/tickets/${ticketId}`, env.VITE_SERVER_URL);
  if (commentsCursor) url.searchParams.set("commentsCursor", commentsCursor);
  const response = await fetch(url, {
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error("Ticket detail request failed");
  // SAFETY: Server ticket detail endpoint returns { ticket: Ticket }.
  return ((await response.json()) as { ticket: Ticket }).ticket;
}

export function ticketDetailQueryOptions(ticketId: string | null) {
  return queryOptions({
    queryKey: ["ticket-detail", ticketId],
    queryFn: ({ signal }) => (ticketId ? readTicketDetail(ticketId, signal) : null),
    enabled: Boolean(ticketId),
    staleTime: 30_000,
  });
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string | URL, init?: RequestInit): Promise<T> {
  const url = path instanceof URL ? path : new URL(path, env.VITE_SERVER_URL);
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type") && !(init.body instanceof FormData)) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers,
  });

  if (response.status === 401) {
    if ("window" in globalThis) {
      globalThis.window.location.assign("/login");
    }
    throw new ApiError("Unauthorized", 401, "UNAUTHORIZED");
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    try {
      const data = await response.json();
      errorCode = data?.error?.code;
    } catch {
      // Non-JSON response
    }
    throw new ApiError(
      errorCode || `Request failed with status ${response.status}`,
      response.status,
      errorCode,
    );
  }

  // SAFETY: Server JSON responses are parsed and cast to expected payload type T.
  return (await response.json()) as T;
}

export async function createComment(ticketId: string, body: string): Promise<Comment> {
  const data = await apiFetch<{ comment: Comment }>(`/api/tickets/${ticketId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  return data.comment;
}

export async function updateTicketStatus(
  ticketId: string,
  status: Ticket["status"],
): Promise<{ id: string; status: Ticket["status"]; updatedAt: string }> {
  const data = await apiFetch<{
    ticket: { id: string; status: Ticket["status"]; updatedAt: string };
  }>(`/api/tickets/${ticketId}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
  return data.ticket;
}

export async function claimTicket(
  ticketId: string,
): Promise<{ ticketId: string; assigneeId: string | null }> {
  return apiFetch<{ ticketId: string; assigneeId: string | null }>(
    `/api/tickets/${ticketId}/claim`,
    {
      method: "POST",
    },
  );
}

export async function selectSolution(
  ticketId: string,
  commentId: string,
): Promise<{ isSolution: boolean }> {
  return apiFetch<{ isSolution: boolean }>(`/api/tickets/${ticketId}/solution`, {
    method: "POST",
    body: JSON.stringify({ commentId }),
  });
}

export async function clearSolution(ticketId: string): Promise<{ isSolution: boolean }> {
  return apiFetch<{ isSolution: boolean }>(`/api/tickets/${ticketId}/solution`, {
    method: "DELETE",
  });
}

export async function deleteComment(ticketId: string, commentId: string): Promise<void> {
  await apiFetch(`/api/tickets/${ticketId}/comments/${commentId}`, {
    method: "DELETE",
  });
}

export async function updateComment(
  ticketId: string,
  commentId: string,
  body: string,
): Promise<Comment> {
  const data = await apiFetch<{ comment: Comment }>(
    `/api/tickets/${ticketId}/comments/${commentId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ body }),
    },
  );
  return data.comment;
}

export type CreateReportInput = {
  ticketId?: string;
  commentId?: string;
  reason: string;
  detail?: string;
};

export async function createReport(input: CreateReportInput): Promise<void> {
  await apiFetch(`/api/forum/reports`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function readTicketStatusHistory(
  ticketId: string,
  signal?: AbortSignal,
): Promise<StatusHistoryEntry[]> {
  const data = await apiFetch<{ history: StatusHistoryEntry[] }>(
    `/api/tickets/${ticketId}/status-history`,
    { signal },
  );
  return data.history;
}

export function statusHistoryQueryOptions(ticketId: string | null, isStaff = true) {
  return queryOptions({
    queryKey: ["ticket-status-history", ticketId],
    queryFn: ({ signal }) => (ticketId ? readTicketStatusHistory(ticketId, signal) : []),
    enabled: Boolean(ticketId && isStaff),
    staleTime: 30_000,
  });
}

export function compactTicketId(id: string) {
  return `TKT-${id.slice(0, 8).toUpperCase()}`;
}

const ticketDateFormatterFr = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});
const ticketDateFormatterEn = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "short",
  timeStyle: "short",
});

export function formatTicketDate(value: string, language: Language = "en") {
  return (language === "fr" ? ticketDateFormatterFr : ticketDateFormatterEn).format(
    new Date(value),
  );
}
type TicketDraft = {
  title: string;
  body: string;
  categorySlug: string;
};
export const emptyTicketDraft: TicketDraft = { title: "", body: "", categorySlug: "" };

const ticketDraftSchema = z.object({
  title: z.string().catch(""),
  body: z.string().catch(""),
  categorySlug: z.string().catch(""),
});

export function readTicketDraft(storageKey: string): TicketDraft {
  if (!("localStorage" in globalThis)) return { ...emptyTicketDraft };
  try {
    const rawDraft = localStorage.getItem(storageKey);
    if (!rawDraft) return { ...emptyTicketDraft };
    const parsed = ticketDraftSchema.safeParse(JSON.parse(rawDraft));
    return parsed.success ? parsed.data : { ...emptyTicketDraft };
  } catch {
    return { ...emptyTicketDraft };
  }
}

export function ticketDraftStorageKey(userId: string) {
  return `c2i-forum:new-ticket-draft:${userId}`;
}
const maxImageBytes = 10 * 1024 * 1024;

export type UploadedForumImage = {
  attachment: string;
  originalName: string;
};

export async function uploadForumImage(file: File): Promise<UploadedForumImage> {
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
  // SAFETY: Image authorization endpoint returns image id and presigned upload configuration.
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
  return {
    attachment: `attachment://${authorization.image.id}`,
    originalName: file.name,
  };
}
