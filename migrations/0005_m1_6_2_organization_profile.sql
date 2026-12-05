ALTER TABLE "organizations" ADD COLUMN "description" varchar(2000);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "industry" varchar(48);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "organization_type" varchar(32);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "headquarters_country" varchar(100);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "headquarters_city" varchar(120);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "logo_url" varchar(2048);