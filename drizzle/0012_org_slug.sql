ALTER TABLE "orgs" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "orgs" ADD CONSTRAINT "orgs_slug_unique" UNIQUE("slug");