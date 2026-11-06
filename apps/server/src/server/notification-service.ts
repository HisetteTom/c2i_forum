import { db } from "@c2i_forum/db";
import { notification, type NotificationType } from "@c2i_forum/db/schema/notification";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";

export interface NotificationPayload {
  id: string;
  recipientId: string;
  ticketId: string;
  type: NotificationType;
  message: string;
  readAt: Date | null;
  createdAt: Date;
}

type Listener = (payload: NotificationPayload) => void;
const subscribers = new Map<string, Set<Listener>>();
export const activeNotificationStreams = new Set<() => void>();

export function closeAllNotificationStreams(): void {
  for (const close of activeNotificationStreams) {
    try {
      close();
    } catch {}
  }
  activeNotificationStreams.clear();
}

export function getActiveNotificationStreamsCount(): number {
  return activeNotificationStreams.size;
}

export function subscribeNotificationUser(recipientId: string, callback: Listener): () => void {
  const list = subscribers.get(recipientId) ?? new Set();
  list.add(callback);
  subscribers.set(recipientId, list);
  return () => {
    list.delete(callback);
    if (list.size === 0) subscribers.delete(recipientId);
  };
}

export function emitNotification(payload: NotificationPayload): void {
  subscribers.get(payload.recipientId)?.forEach((cb) => cb(payload));
}

export type DispatchNotificationInput = {
  recipientId: string;
  ticketId: string;
  type: NotificationType;
  message: string;
  tx?: {
    insert: typeof db.insert;
  };
};

export async function dispatchNotification(
  input: DispatchNotificationInput,
): Promise<NotificationPayload | null> {
  const runner = input.tx ?? db;
  const [inserted] = await runner
    .insert(notification)
    .values({
      recipientId: input.recipientId,
      ticketId: input.ticketId,
      type: input.type,
      message: input.message,
    })
    .returning();

  if (inserted && !input.tx) {
    emitNotification(inserted);
  }
  return inserted ?? null;
}

export async function getUserNotifications(recipientId: string, limit = 50) {
  return await db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, recipientId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(limit);
}

export async function markAllNotificationsRead(recipientId: string) {
  const updated = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.recipientId, recipientId), isNull(notification.readAt)))
    .returning();
  return { updatedCount: updated.length };
}

export async function markNotificationRead(input: { id: string; recipientId: string }) {
  if (!z.uuid().safeParse(input.id).success) {
    return { kind: "invalid-id" as const };
  }
  const [updated] = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.id, input.id), eq(notification.recipientId, input.recipientId)))
    .returning();
  if (!updated) {
    return { kind: "not-found" as const };
  }
  return { kind: "ok" as const, notification: updated };
}

export async function deleteNotification(input: { id: string; recipientId: string }) {
  if (!z.uuid().safeParse(input.id).success) {
    return { kind: "invalid-id" as const };
  }
  const [deleted] = await db
    .delete(notification)
    .where(and(eq(notification.id, input.id), eq(notification.recipientId, input.recipientId)))
    .returning();
  if (!deleted) {
    return { kind: "not-found" as const };
  }
  return { kind: "ok" as const };
}

export async function clearNotifications(input: { recipientId: string; filter?: "read" | "all" }) {
  const filter = input.filter || "read";
  const condition =
    filter === "all"
      ? eq(notification.recipientId, input.recipientId)
      : and(eq(notification.recipientId, input.recipientId), isNotNull(notification.readAt));

  const deleted = await db.delete(notification).where(condition).returning();
  return { deletedCount: deleted.length };
}

// Must stay well below the server idleTimeout (src/index.ts) and typical
// proxy idle timeouts so the stream is never considered idle.
export const NOTIFICATION_STREAM_PING_MS = 20_000;

export async function createNotificationStream(
  recipientId: string,
  stream: {
    writeSSE: (params: { event?: string; data: string }) => Promise<void>;
    onAbort: (cb: () => void) => void;
    close?: () => void;
  },
) {
  let isClosed = false;
  let unsubscribe: (() => void) | undefined;
  let pingInterval: ReturnType<typeof setInterval> | undefined;
  let resolveAbort: (() => void) | undefined;

  const cleanup = () => {
    if (isClosed) return;
    isClosed = true;
    if (unsubscribe) unsubscribe();
    if (pingInterval) clearInterval(pingInterval);
    activeNotificationStreams.delete(cleanup);
    resolveAbort?.();
    try {
      void stream.close?.();
    } catch {}
  };

  activeNotificationStreams.add(cleanup);
  stream.onAbort(cleanup);

  try {
    await stream.writeSSE({
      event: "connected",
      data: JSON.stringify({ userId: recipientId }),
    });

    if (isClosed) return;

    unsubscribe = subscribeNotificationUser(recipientId, async (data) => {
      try {
        await stream.writeSSE({
          event: "notification",
          data: JSON.stringify({
            id: data.id,
            recipientId: data.recipientId,
            ticketId: data.ticketId,
            type: data.type,
            message: data.message,
            readAt: data.readAt ? data.readAt.toISOString() : null,
            createdAt: data.createdAt ? data.createdAt.toISOString() : new Date().toISOString(),
          }),
        });
      } catch {
        cleanup();
      }
    });

    pingInterval = setInterval(async () => {
      try {
        await stream.writeSSE({
          event: "ping",
          data: "{}",
        });
      } catch {
        cleanup();
      }
    }, NOTIFICATION_STREAM_PING_MS);

    if (isClosed) return;

    await new Promise<void>((resolve) => {
      resolveAbort = resolve;
      stream.onAbort(resolve);
    });
  } finally {
    cleanup();
  }
}
