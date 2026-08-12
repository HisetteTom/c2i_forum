import app from "../app";
import { db } from "@c2i_forum/db";
import { notification } from "@c2i_forum/db/schema/notification";
import { and, desc, eq, isNotNull, lt } from "drizzle-orm";
import { createRoute, z } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";

const getNotificationsRoute = createRoute({
  method: "get",
  path: "/api/notifications",
  tags: ["Notifications"],
  summary: "List the current user's notifications",
  responses: { 200: { description: "Notification inbox" } },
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

app.openapi(getNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await db
    .delete(notification)
    .where(
      and(
        eq(notification.recipientId, recipientId),
        isNotNull(notification.readAt),
        lt(notification.readAt, thirtyDaysAgo),
      ),
    )
    .catch(() => null);

  const items = await db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, recipientId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(50);
  return c.json({ items });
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

const streamNotificationsRoute = createRoute({
  method: "get",
  path: "/api/notifications/stream",
  tags: ["Notifications"],
  summary: "Stream real-time notification events",
  responses: { 200: { description: "Notification SSE stream" } },
});

app.openapi(streamNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      data: JSON.stringify({ type: "SIGNAL_CONNECTED", recipientId }),
      event: "connected",
    });
    const interval = setInterval(async () => {
      await stream.writeSSE({ data: "ping", event: "ping" }).catch(() => {
        clearInterval(interval);
      });
    }, 20000);
    stream.onAbort(() => {
      clearInterval(interval);
    });
  });
});
