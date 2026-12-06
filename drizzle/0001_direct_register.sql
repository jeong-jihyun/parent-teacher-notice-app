ALTER TABLE "invites" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "display_name" text;--> statement-breakpoint
CREATE INDEX "invites_email" ON "invites" USING btree ("email");