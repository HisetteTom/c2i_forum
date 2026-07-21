CREATE TYPE "public"."image_status" AS ENUM('QUARANTINED', 'ATTACHED');--> statement-breakpoint
CREATE TABLE "image" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uploader_id" text NOT NULL,
	"ticket_id" uuid,
	"comment_id" uuid,
	"object_key" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"status" "image_status" DEFAULT 'QUARANTINED' NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"attached_at" timestamp,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "image_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "image_single_parent_check" CHECK (("image"."ticket_id" IS NULL AND "image"."comment_id" IS NULL) OR ("image"."ticket_id" IS NOT NULL AND "image"."comment_id" IS NULL) OR ("image"."ticket_id" IS NULL AND "image"."comment_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "image" ADD CONSTRAINT "image_uploader_id_user_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "image" ADD CONSTRAINT "image_ticket_id_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "image" ADD CONSTRAINT "image_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "image_ticket_idx" ON "image" USING btree ("ticket_id","created_at","id");--> statement-breakpoint
CREATE INDEX "image_comment_idx" ON "image" USING btree ("comment_id","created_at","id");--> statement-breakpoint
CREATE INDEX "image_quarantine_idx" ON "image" USING btree ("status","expires_at");