import { index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const moderationTargetTypeValues = ["TICKET", "COMMENT"] as const;
export type ModerationTargetType = (typeof moderationTargetTypeValues)[number];
export const moderationTargetType = pgEnum("moderation_target_type", moderationTargetTypeValues);

export const moderationActionValues = [
  "HELD",
  "APPROVED",
  "REJECTED",
  "SOFT_REMOVED",
  "SOFT_HIDDEN",
  "REDACTED",
  "DELETED",
] as const;
export type ModerationAction = (typeof moderationActionValues)[number];
export const moderationAction = pgEnum("moderation_action", moderationActionValues);

export const moderationSourceValues = ["HELD", "REPORT"] as const;
export type ModerationSource = (typeof moderationSourceValues)[number];
export const moderationSource = pgEnum("moderation_source", moderationSourceValues);

export const moderationAudit = pgTable(
  "moderation_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    targetType: moderationTargetType("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    action: moderationAction("action").notNull(),
    source: moderationSource("source").default("HELD").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    reason: text("reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("moderation_audit_actor_idx").on(table.actorId),
    index("moderation_audit_target_idx").on(table.targetType, table.targetId, table.createdAt),
    index("moderation_audit_created_idx").on(table.createdAt, table.id),
  ],
);
