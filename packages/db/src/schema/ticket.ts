import { sql } from "drizzle-orm";
import { boolean, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { category } from "./category";
import { user } from "./auth";

export const ticketStatusValues = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
export type TicketStatus = (typeof ticketStatusValues)[number];
export const ticketStatus = pgEnum("ticket_status", ticketStatusValues);
export const moderationStatusValues = ["APPROVED", "PENDING", "REJECTED", "REMOVED"] as const;
export type ModerationStatus = (typeof moderationStatusValues)[number];
export const moderationStatus = pgEnum("moderation_status", moderationStatusValues);
export const ticket = pgTable(
  "ticket",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "restrict" }),
    status: ticketStatus("status").default("OPEN").notNull(),
    assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
    moderationStatus: moderationStatus("moderation_status").default("APPROVED").notNull(),
    moderationMessage: text("moderation_message"),
    isVisible: boolean("is_visible").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("ticket_activity_idx").on(table.updatedAt, table.id),
    index("ticket_status_activity_idx").on(table.status, table.updatedAt, table.id),
    index("ticket_assignee_status_idx").on(table.assigneeId, table.status, table.updatedAt),
    index("ticket_category_activity_idx").on(table.categoryId, table.updatedAt, table.id),
    index("ticket_author_activity_idx").on(table.authorId, table.updatedAt, table.id),
    index("ticket_visibility_idx").on(table.isVisible),
    index("ticket_search_idx").using(
      "gin",
      sql`to_tsvector('simple', coalesce(${table.title}, '') || ' ' || coalesce(${table.body}, ''))`,
    ),
  ],
);
