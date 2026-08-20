import type { NotificationType } from "@c2i_forum/db/schema/notification";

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

export const notificationBus = {
  emitNotification(payload: NotificationPayload): void {
    subscribers.get(payload.recipientId)?.forEach((cb) => cb(payload));
  },
  subscribeUser(recipientId: string, callback: Listener): () => void {
    const list = subscribers.get(recipientId) ?? new Set();
    list.add(callback);
    subscribers.set(recipientId, list);
    return () => {
      list.delete(callback);
      if (list.size === 0) subscribers.delete(recipientId);
    };
  },
};
