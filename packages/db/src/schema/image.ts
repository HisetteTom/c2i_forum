import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { user } from "./auth";
import { ticket } from "./ticket";
import { comment } from "./comment";

export const imageStatusValues = ["QUARANTINED", "ATTACHED"] as const;
export type ImageStatus = (typeof imageStatusValues)[number];
export const imageStatus = pgEnum("image_status", imageStatusValues);

export const image = pgTable(
  "image",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    uploaderId: text("uploader_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ticketId: uuid("ticket_id").references(() => ticket.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comment.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    status: imageStatus("status").default("QUARANTINED").notNull(),
    isVisible: boolean("is_visible").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    attachedAt: timestamp("attached_at"),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    check(
      "image_single_parent_check",
      sql`(${table.ticketId} IS NULL AND ${table.commentId} IS NULL) OR (${table.ticketId} IS NOT NULL AND ${table.commentId} IS NULL) OR (${table.ticketId} IS NULL AND ${table.commentId} IS NOT NULL)`,
    ),
    index("image_uploader_idx").on(table.uploaderId),
    index("image_ticket_idx").on(table.ticketId, table.createdAt, table.id),
    index("image_comment_idx").on(table.commentId, table.createdAt, table.id),
    index("image_quarantine_idx").on(table.status, table.expiresAt),
  ],
);
