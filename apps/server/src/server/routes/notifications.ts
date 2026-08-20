import app from "../app";
import { db } from "@c2i_forum/db";
import { notification } from "@c2i_forum/db/schema/notification";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { createRoute, z } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";
import { notificationBus } from "../notification-bus";
import {
  activeNotificationStreams,
  closeAllNotificationStreams,
  getActiveNotificationStreamsCount,
} from "../notification-streams";

export { closeAllNotificationStreams, getActiveNotificationStreamsCount };

const getNotificationsRoute = createRoute({
  method: "get",
  path: "/api/notifications",
  tags: ["Notifications"],
  summary: "List the current user's notifications",
  responses: { 200: { description: "Notification inbox" } },
});

const markAllNotificationsReadRoute = createRoute({
  method: "patch",
  path: "/api/notifications/read-all",
  tags: ["Notifications"],
  summary: "Mark all notifications as read for the current user",
  responses: {
    200: { description: "All unread notifications marked read" },
  },
});

const markNotificationReadRoute = createRoute({
  method: "patch",
  path: "/api/notifications/{id}/read",
  tags: ["Notifications"],
  summary: "Mark one notification as read",
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: "Notification marked read" },
    400: { description: "Invalid notification ID" },
    404: { description: "Notification not found" },
  },
});

const deleteNotificationRoute = createRoute({
  method: "delete",
  path: "/api/notifications/{id}",
  tags: ["Notifications"],
  summary: "Delete one notification",
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: "Notification deleted" },
    400: { description: "Invalid notification ID" },
    404: { description: "Notification not found" },
  },
});

const clearNotificationsRoute = createRoute({
  method: "delete",
  path: "/api/notifications",
  tags: ["Notifications"],
  summary: "Clear notifications (defaults to read only)",
  request: {
    query: z.object({
      filter: z.enum(["read", "all"]).optional(),
    }),
  },
  responses: {
    200: { description: "Notifications cleared" },
  },
});

app.openapi(getNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const items = await db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, recipientId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(50);
  return c.json({ items });
});

app.openapi(markAllNotificationsReadRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const updated = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.recipientId, recipientId), isNull(notification.readAt)))
    .returning();
  return c.json({ updatedCount: updated.length });
});

app.openapi(markNotificationReadRoute, async (c) => {
  const notificationId = c.req.param("id");
  if (!z.uuid().safeParse(notificationId).success) {
    return c.json(
      { error: { code: "INVALID_NOTIFICATION_ID", message: "Notification identifier is invalid" } },
      400,
    );
  }
  const [updated] = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notification.id, notificationId),
        eq(notification.recipientId, c.get("forumSession").user.id),
      ),
    )
    .returning();
  if (!updated) {
    return c.json(
      { error: { code: "NOTIFICATION_NOT_FOUND", message: "Notification was not found" } },
      404,
    );
  }
  return c.json({ notification: updated });
});

app.openapi(deleteNotificationRoute, async (c) => {
  const notificationId = c.req.param("id");
  if (!z.uuid().safeParse(notificationId).success) {
    return c.json(
      { error: { code: "INVALID_NOTIFICATION_ID", message: "Notification identifier is invalid" } },
      400,
    );
  }
  const [deleted] = await db
    .delete(notification)
    .where(
      and(
        eq(notification.id, notificationId),
        eq(notification.recipientId, c.get("forumSession").user.id),
      ),
    )
    .returning();
  if (!deleted) {
    return c.json(
      { error: { code: "NOTIFICATION_NOT_FOUND", message: "Notification was not found" } },
      404,
    );
  }
  return c.json({ success: true });
});

app.openapi(clearNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const filter = c.req.query("filter") || "read";

  const condition =
    filter === "all"
      ? eq(notification.recipientId, recipientId)
      : and(eq(notification.recipientId, recipientId), isNotNull(notification.readAt));

  const deleted = await db.delete(notification).where(condition).returning();
  return c.json({ deletedCount: deleted.length });
});

// SSE Stream for live signals
app.get("/api/notifications/stream", async (c) => {
  const session = c.get("forumSession");
  const recipientId = session.user.id;

  return streamSSE(c, async (stream) => {
    let isClosed = false;
    let unsubscribe: (() => void) | undefined;
    let pingInterval: ReturnType<typeof setInterval> | undefined;

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      if (unsubscribe) unsubscribe();
      if (pingInterval) clearInterval(pingInterval);
      activeNotificationStreams.delete(cleanup);
      try {
        void stream.close();
      } catch {
        // Stream may already be closed
      }
    };

    activeNotificationStreams.add(cleanup);
    stream.onAbort(cleanup);

    await stream.writeSSE({
      event: "connected",
      data: JSON.stringify({ userId: recipientId }),
    });

    unsubscribe = notificationBus.subscribeUser(recipientId, async (data) => {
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
    }, 25000);

    await new Promise<void>((resolve) => {
      stream.onAbort(resolve);
    });
  });
});
