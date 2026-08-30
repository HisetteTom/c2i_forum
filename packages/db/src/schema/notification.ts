import { index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { ticket } from "./ticket";
import { user } from "./auth";

export const notificationTypeValues = [
  "TICKET_COMMENTED",
  "TICKET_STATUS_CHANGED",
  "TICKET_ASSIGNED",
] as const;
export type NotificationType = (typeof notificationTypeValues)[number];
export const notificationType = pgEnum("notification_type", notificationTypeValues);

export const notification = pgTable(
  "notification",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    type: notificationType("type").notNull(),
    message: text("message").notNull(),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("notification_ticket_idx").on(table.ticketId),
    index("notification_recipient_created_idx").on(table.recipientId, table.createdAt, table.id),
    index("notification_recipient_unread_idx").on(table.recipientId, table.readAt, table.createdAt),
  ],
);
