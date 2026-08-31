import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";
import { ticket, ticketStatus } from "./ticket";

export const ticketStatusHistory = pgTable(
  "ticket_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    fromStatus: ticketStatus("from_status"),
    toStatus: ticketStatus("to_status").notNull(),
    changedById: text("changed_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("ticket_status_history_changed_by_idx").on(table.changedById),
    index("ticket_status_history_ticket_idx").on(table.ticketId, table.createdAt, table.id),
  ],
);
