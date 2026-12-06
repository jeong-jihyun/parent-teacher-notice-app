ALTER TABLE "invites" ADD COLUMN "joined_on" text;--> statement-breakpoint
ALTER TABLE "org_teachers" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "org_teachers" ADD COLUMN "joined_on" text;--> statement-breakpoint
ALTER TABLE "org_teachers" ADD COLUMN "left_on" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "photo_key" text;