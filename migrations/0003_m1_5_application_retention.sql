ALTER TABLE "opportunity_audit_events" DROP CONSTRAINT "opportunity_audit_events_application_id_opportunity_applications_id_fk";
--> statement-breakpoint
ALTER TABLE "opportunity_applications" ADD COLUMN "retention_expires_at" timestamp with time zone DEFAULT now() + interval '365 days' NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunity_audit_events" ADD CONSTRAINT "opportunity_audit_events_application_id_opportunity_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."opportunity_applications"("id") ON DELETE set null ON UPDATE no action;