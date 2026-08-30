import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { streamSSE } from "hono/streaming";
import {
  clearNotifications,
  closeAllNotificationStreams,
  createNotificationStream,
  deleteNotification,
  getActiveNotificationStreamsCount,
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../notification-service";

export { closeAllNotificationStreams, getActiveNotificationStreamsCount };

export const notificationsRouter = new OpenAPIHono<{ Variables: AppVariables }>();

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

notificationsRouter.openapi(getNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const items = await getUserNotifications(recipientId);
  return c.json({ items });
});

notificationsRouter.openapi(markAllNotificationsReadRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const result = await markAllNotificationsRead(recipientId);
  return c.json(result);
});

notificationsRouter.openapi(markNotificationReadRoute, async (c) => {
  const notificationId = c.req.param("id");
  const result = await markNotificationRead({
    id: notificationId,
    recipientId: c.get("forumSession").user.id,
  });

  if (result.kind === "invalid-id") {
    return c.json(
      { error: { code: "INVALID_NOTIFICATION_ID", message: "Notification identifier is invalid" } },
      400,
    );
  }
  if (result.kind === "not-found") {
    return c.json(
      { error: { code: "NOTIFICATION_NOT_FOUND", message: "Notification was not found" } },
      404,
    );
  }
  return c.json({ notification: result.notification });
});

notificationsRouter.openapi(deleteNotificationRoute, async (c) => {
  const notificationId = c.req.param("id");
  const result = await deleteNotification({
    id: notificationId,
    recipientId: c.get("forumSession").user.id,
  });

  if (result.kind === "invalid-id") {
    return c.json(
      { error: { code: "INVALID_NOTIFICATION_ID", message: "Notification identifier is invalid" } },
      400,
    );
  }
  if (result.kind === "not-found") {
    return c.json(
      { error: { code: "NOTIFICATION_NOT_FOUND", message: "Notification was not found" } },
      404,
    );
  }
  return c.json({ success: true });
});

notificationsRouter.openapi(clearNotificationsRoute, async (c) => {
  const recipientId = c.get("forumSession").user.id;
  const rawFilter = c.req.query("filter");
  const filter = rawFilter === "all" ? "all" : "read";
  const result = await clearNotifications({ recipientId, filter });
  return c.json(result);
});

// SSE Stream for live signals
notificationsRouter.get("/api/notifications/stream", async (c) => {
  const session = c.get("forumSession");
  const recipientId = session.user.id;

  return streamSSE(c, async (stream) => {
    await createNotificationStream(recipientId, stream);
  });
});

export default notificationsRouter;
