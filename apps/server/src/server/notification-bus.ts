import { EventEmitter } from "node:events";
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

class NotificationBus extends EventEmitter {
  constructor() {
    super();
    // Allow large numbers of concurrent SSE connections without warning
    this.setMaxListeners(1000);
  }

  emitNotification(payload: NotificationPayload): void {
    this.emit(`user:${payload.recipientId}`, payload);
  }

  subscribeUser(recipientId: string, callback: (payload: NotificationPayload) => void): () => void {
    const channel = `user:${recipientId}`;
    this.on(channel, callback);
    return () => {
      this.off(channel, callback);
    };
  }
}

export const notificationBus = new NotificationBus();
