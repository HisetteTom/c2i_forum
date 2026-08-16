import { env } from "@c2i_forum/env/web";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { Language } from "@/lib/i18n-core";
import type { Ticket, TicketListResponse } from "./types";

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

export function ticketDetailQueryOptions(ticketId: string) {
  return queryOptions({
    queryKey: ["ticket-detail", ticketId],
    queryFn: ({ signal }) => readTicketDetail(ticketId, signal),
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
