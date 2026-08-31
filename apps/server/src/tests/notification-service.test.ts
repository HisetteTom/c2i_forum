import { beforeEach, describe, expect, test, vi } from "vitest";
import { db, resetDatabase } from "./test-utils";
import { createCategory, createStaffCookie, createUser } from "./ticket-fixtures";
import { createTicket } from "../server/ticket-discussion-service";
import {
  clearNotifications,
  closeAllNotificationStreams,
  createNotificationStream,
  deleteNotification,
  dispatchNotification,
  emitNotification,
  getActiveNotificationStreamsCount,
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotificationUser,
} from "../server/notification-service";

beforeEach(resetDatabase);

describe("Notification domain module (notification-service)", () => {
  test("dispatchNotification persists to database and broadcasts to subscribers", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "network");
    const userId = await createUser("notif-user@junia.com");
    if (!userId) throw new Error("User creation failed");

    const ticketRes = await createTicket({
      authorId: userId,
      categorySlug: "network",
      title: "Wi-Fi is down",
      body: "Cannot connect to eduroam.",
    });
    if (ticketRes.kind !== "created") throw new Error("Ticket creation failed");

    const received: unknown[] = [];
    const unsubscribe = subscribeNotificationUser(userId, (payload) => {
      received.push(payload);
    });

    const notif = await dispatchNotification({
      recipientId: userId,
      ticketId: ticketRes.ticket.id,
      type: "TICKET_STATUS_CHANGED",
      message: "Ticket status updated to IN_PROGRESS",
    });

    expect(notif).not.toBeNull();
    expect(notif?.recipientId).toBe(userId);
    expect(notif?.ticketId).toBe(ticketRes.ticket.id);
    expect(notif?.type).toBe("TICKET_STATUS_CHANGED");
    expect(notif?.message).toBe("Ticket status updated to IN_PROGRESS");
    expect(notif?.readAt).toBeNull();

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual(notif);

    unsubscribe();

    // After unsubscribe, no further events received
    await dispatchNotification({
      recipientId: userId,
      ticketId: ticketRes.ticket.id,
      type: "TICKET_COMMENTED",
      message: "A new comment was posted.",
    });
    expect(received).toHaveLength(1);
  });

  test("dispatchNotification does not broadcast during a rolled-back transaction", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "hardware");
    const userId = await createUser("rollback-user@junia.com");
    if (!userId) throw new Error("User creation failed");

    const ticketRes = await createTicket({
      authorId: userId,
      categorySlug: "hardware",
      title: "Key broken",
      body: "Spacebar doesn't click.",
    });
    if (ticketRes.kind !== "created") throw new Error("Ticket creation failed");

    const received: unknown[] = [];
    const unsubscribe = subscribeNotificationUser(userId, (payload) => {
      received.push(payload);
    });

    await expect(
      db.transaction(async (tx) => {
        await dispatchNotification({
          recipientId: userId,
          ticketId: ticketRes.ticket.id,
          type: "TICKET_ASSIGNED",
          message: "Technician assigned",
          tx,
        });
        throw new Error("Simulated transaction rollback");
      }),
    ).rejects.toThrow("Simulated transaction rollback");

    // No event should have been emitted to subscriber
    expect(received).toHaveLength(0);

    const inbox = await getUserNotifications(userId);
    expect(inbox).toHaveLength(0);

    unsubscribe();
  });

  test("dispatchNotification works atomically inside a transaction with post-commit emit", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "hardware");
    const userId = await createUser("tx-user@junia.com");
    if (!userId) throw new Error("User creation failed");

    const ticketRes = await createTicket({
      authorId: userId,
      categorySlug: "hardware",
      title: "Key broken",
      body: "Spacebar doesn't click.",
    });
    if (ticketRes.kind !== "created") throw new Error("Ticket creation failed");

    const received: unknown[] = [];
    const unsubscribe = subscribeNotificationUser(userId, (payload) => {
      received.push(payload);
    });

    let insertedNotification: Parameters<typeof emitNotification>[0] | null = null;
    await db.transaction(async (tx) => {
      insertedNotification = await dispatchNotification({
        recipientId: userId,
        ticketId: ticketRes.ticket.id,
        type: "TICKET_ASSIGNED",
        message: "Technician assigned",
        tx,
      });
      expect(insertedNotification?.type).toBe("TICKET_ASSIGNED");
      // During transaction, subscriber has not received yet
      expect(received).toHaveLength(0);
    });

    // After commit, emit post-commit
    if (insertedNotification) {
      emitNotification(insertedNotification);
    }
    expect(received).toHaveLength(1);

    const inbox = await getUserNotifications(userId);
    expect(inbox).toHaveLength(1);
    expect(inbox[0]?.type).toBe("TICKET_ASSIGNED");

    unsubscribe();
  });

  test("inbox queries and read-status mutations work as expected", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "software");
    const user1 = await createUser("user1-notif@junia.com");
    const user2 = await createUser("user2-notif@junia.com");
    if (!user1 || !user2) throw new Error("Users not created");

    const ticketRes = await createTicket({
      authorId: user1,
      categorySlug: "software",
      title: "IDE issue",
      body: "Need VS Code license.",
    });
    if (ticketRes.kind !== "created") throw new Error("Ticket creation failed");

    // Create 3 notifications for user1
    const n1 = await dispatchNotification({
      recipientId: user1,
      ticketId: ticketRes.ticket.id,
      type: "TICKET_ASSIGNED",
      message: "Assignment 1",
    });
    const n2 = await dispatchNotification({
      recipientId: user1,
      ticketId: ticketRes.ticket.id,
      type: "TICKET_COMMENTED",
      message: "Comment 1",
    });
    const n3 = await dispatchNotification({
      recipientId: user1,
      ticketId: ticketRes.ticket.id,
      type: "TICKET_STATUS_CHANGED",
      message: "Status changed",
    });

    if (!n1 || !n2 || !n3) throw new Error("Notifications creation failed");

    // 1. getUserNotifications respects limit and user isolation
    const user1Inbox = await getUserNotifications(user1, 2);
    expect(user1Inbox).toHaveLength(2);
    expect(user1Inbox[0]?.id).toBe(n3.id);

    const user2Inbox = await getUserNotifications(user2);
    expect(user2Inbox).toHaveLength(0);

    // 2. markNotificationRead
    const invalidIdRes = await markNotificationRead({ id: "invalid-uuid", recipientId: user1 });
    expect(invalidIdRes.kind).toBe("invalid-id");

    const wrongOwnerRes = await markNotificationRead({ id: n1.id, recipientId: user2 });
    expect(wrongOwnerRes.kind).toBe("not-found");

    const markRes = await markNotificationRead({ id: n1.id, recipientId: user1 });
    expect(markRes.kind).toBe("ok");
    if (markRes.kind === "ok") {
      expect(markRes.notification.readAt).not.toBeNull();
    }

    // 3. markAllNotificationsRead
    const markAllRes = await markAllNotificationsRead(user1);
    expect(markAllRes.updatedCount).toBe(2); // n2 and n3 were unread

    // 4. deleteNotification
    const deleteInvalidRes = await deleteNotification({ id: "invalid-uuid", recipientId: user1 });
    expect(deleteInvalidRes.kind).toBe("invalid-id");

    const deleteWrongOwnerRes = await deleteNotification({ id: n2.id, recipientId: user2 });
    expect(deleteWrongOwnerRes.kind).toBe("not-found");

    const deleteRes = await deleteNotification({ id: n2.id, recipientId: user1 });
    expect(deleteRes.kind).toBe("ok");

    // 5. clearNotifications
    // User1 has n1 (read) and n3 (read). Delete read notifications.
    const clearReadRes = await clearNotifications({ recipientId: user1, filter: "read" });
    expect(clearReadRes.deletedCount).toBe(2);

    const finalInbox = await getUserNotifications(user1);
    expect(finalInbox).toHaveLength(0);
  });

  test("stream connection lifecycle and shutdown management", async () => {
    const userId = await createUser("stream-user@junia.com");
    if (!userId) throw new Error("User creation failed");

    expect(getActiveNotificationStreamsCount()).toBe(0);

    const abortCallbacks: Array<() => void> = [];
    const mockWriteSSE = vi.fn().mockResolvedValue(undefined);
    const mockClose = vi.fn();

    const streamPromise = createNotificationStream(userId, {
      writeSSE: mockWriteSSE,
      onAbort: (cb) => {
        abortCallbacks.push(cb);
      },
      close: mockClose,
    });

    expect(getActiveNotificationStreamsCount()).toBe(1);
    expect(mockWriteSSE).toHaveBeenCalledWith({
      event: "connected",
      data: JSON.stringify({ userId }),
    });

    // Close all streams (e.g. graceful shutdown)
    closeAllNotificationStreams();
    expect(mockClose).toHaveBeenCalled();
    expect(getActiveNotificationStreamsCount()).toBe(0);

    // Ensure the stream promise resolves cleanly upon closeAllNotificationStreams
    await streamPromise;
  });
});
