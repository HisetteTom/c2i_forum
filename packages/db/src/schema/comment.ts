import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { moderationStatus, ticket } from "./ticket";
import { user } from "./auth";

export const comment = pgTable(
  "comment",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    isSolution: boolean("is_solution").default(false).notNull(),
    moderationStatus: moderationStatus("moderation_status").default("APPROVED").notNull(),
    moderationMessage: text("moderation_message"),
    isRedacted: boolean("is_redacted").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("comment_author_idx").on(table.authorId),
    index("comment_ticket_activity_idx").on(table.ticketId, table.createdAt, table.id),
    uniqueIndex("comment_one_solution_per_ticket_idx")
      .on(table.ticketId)
      .where(sql`is_solution = true`),
  ],
);
