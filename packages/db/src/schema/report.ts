import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { comment } from "./comment";
import { ticket } from "./ticket";

export const reportReasonValues = ["ABUSE", "SPAM", "HARASSMENT", "SECURITY", "OTHER"] as const;
export type ReportReason = (typeof reportReasonValues)[number];
export const reportReason = pgEnum("report_reason", reportReasonValues);

export const reportStatusValues = ["OPEN", "RESOLVED", "REJECTED"] as const;
export type ReportStatus = (typeof reportStatusValues)[number];
export const reportStatus = pgEnum("report_status", reportStatusValues);

export const report = pgTable(
  "report",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ticketId: uuid("ticket_id").references(() => ticket.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comment.id, { onDelete: "cascade" }),
    reason: reportReason("reason").notNull(),
    detail: text("detail"),
    status: reportStatus("status").default("OPEN").notNull(),
    resolution: text("resolution"),
    resolvedById: text("resolved_by_id").references(() => user.id, { onDelete: "restrict" }),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check(
      "report_single_target_check",
      sql`(${table.ticketId} IS NOT NULL AND ${table.commentId} IS NULL) OR (${table.ticketId} IS NULL AND ${table.commentId} IS NOT NULL)`,
    ),
    index("report_reporter_idx").on(table.reporterId),
    index("report_resolved_by_idx").on(table.resolvedById),
    index("report_status_created_idx").on(table.status, table.createdAt, table.id),
    index("report_ticket_idx").on(table.ticketId, table.createdAt),
    index("report_comment_idx").on(table.commentId, table.createdAt),
    uniqueIndex("report_reporter_ticket_open_unique")
      .on(table.reporterId, table.ticketId)
      .where(sql`${table.status} = 'OPEN'`),
    uniqueIndex("report_reporter_comment_open_unique")
      .on(table.reporterId, table.commentId)
      .where(sql`${table.status} = 'OPEN'`),
  ],
);
