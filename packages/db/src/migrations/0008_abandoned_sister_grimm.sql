CREATE TYPE "public"."moderation_source" AS ENUM('HELD', 'REPORT');--> statement-breakpoint
ALTER TYPE "public"."moderation_action" ADD VALUE 'REDACTED';--> statement-breakpoint
ALTER TYPE "public"."moderation_action" ADD VALUE 'DELETED';--> statement-breakpoint
ALTER TABLE "moderation_audit" ADD COLUMN "source" "moderation_source" DEFAULT 'HELD' NOT NULL;