CREATE TYPE "public"."moderation_status" AS ENUM('APPROVED', 'PENDING', 'REJECTED', 'REMOVED');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('ABUSE', 'SPAM', 'HARASSMENT', 'SECURITY', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('OPEN', 'RESOLVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."moderation_action" AS ENUM('HELD', 'APPROVED', 'REJECTED', 'SOFT_REMOVED', 'SOFT_HIDDEN');--> statement-breakpoint
CREATE TYPE "public"."moderation_target_type" AS ENUM('TICKET', 'COMMENT');--> statement-breakpoint
CREATE TABLE "report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" text NOT NULL,
	"ticket_id" uuid,
	"comment_id" uuid,
	"reason" "report_reason" NOT NULL,
	"detail" text,
	"status" "report_status" DEFAULT 'OPEN' NOT NULL,
	"resolution" text,
	"resolved_by_id" text,
	"resolved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "report_single_target_check" CHECK (("report"."ticket_id" IS NOT NULL AND "report"."comment_id" IS NULL) OR ("report"."ticket_id" IS NULL AND "report"."comment_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "moderation_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_type" "moderation_target_type" NOT NULL,
	"target_id" uuid NOT NULL,
	"action" "moderation_action" NOT NULL,
	"actor_id" text NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "moderation_status" "moderation_status" DEFAULT 'APPROVED' NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "moderation_message" text;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "moderation_status" "moderation_status" DEFAULT 'APPROVED' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "moderation_message" text;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_ticket_id_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_resolved_by_id_user_id_fk" FOREIGN KEY ("resolved_by_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_audit" ADD CONSTRAINT "moderation_audit_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_status_created_idx" ON "report" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "report_ticket_idx" ON "report" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "report_comment_idx" ON "report" USING btree ("comment_id","created_at");--> statement-breakpoint
CREATE INDEX "moderation_audit_target_idx" ON "moderation_audit" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
CREATE INDEX "moderation_audit_created_idx" ON "moderation_audit" USING btree ("created_at","id");