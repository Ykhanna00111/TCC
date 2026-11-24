CREATE TABLE "opportunity_application_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"author_user_id" varchar NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opportunity_applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_id" integer NOT NULL,
	"organization_id" varchar NOT NULL,
	"candidate_user_id" varchar NOT NULL,
	"status" varchar(24) DEFAULT 'submitted' NOT NULL,
	"shared_sections" text[] NOT NULL,
	"shared_profile" jsonb NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"consent_version" varchar(32) NOT NULL,
	"recipient_organization_name" varchar(160) NOT NULL,
	"opportunity_title" varchar(200) NOT NULL,
	"candidate_message" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "opportunity_applications_status_chk" CHECK ("opportunity_applications"."status" IN ('submitted', 'under_review', 'shortlisted', 'interview', 'selected', 'rejected', 'withdrawn')),
	CONSTRAINT "opportunity_applications_sections_array_chk" CHECK (cardinality("opportunity_applications"."shared_sections") > 0)
);
--> statement-breakpoint
CREATE TABLE "opportunity_audit_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_user_id" varchar NOT NULL,
	"organization_id" varchar,
	"job_id" integer,
	"application_id" integer,
	"action" varchar(48) NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization_memberships" (
	"id" serial PRIMARY KEY NOT NULL,
	"organization_id" varchar NOT NULL,
	"user_id" varchar NOT NULL,
	"role" varchar(24) DEFAULT 'employer' NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_memberships_role_chk" CHECK ("organization_memberships"."role" IN ('owner', 'employer')),
	CONSTRAINT "organization_memberships_status_chk" CHECK ("organization_memberships"."status" IN ('active', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(160) NOT NULL,
	"website" varchar(2048),
	"evidence_status" varchar(24) DEFAULT 'unverified' NOT NULL,
	"created_by" varchar NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_evidence_status_chk" CHECK ("organizations"."evidence_status" = 'unverified')
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "organization_id" varchar;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "responsibilities" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "required_skills" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "preferred_skills" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "experience_requirements" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "specialization" varchar(80);--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "application_deadline" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "application_instructions" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "publication_status" varchar(16) DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "opportunity_application_notes" ADD CONSTRAINT "opportunity_application_notes_application_id_opportunity_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."opportunity_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_application_notes" ADD CONSTRAINT "opportunity_application_notes_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_applications" ADD CONSTRAINT "opportunity_applications_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_applications" ADD CONSTRAINT "opportunity_applications_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_applications" ADD CONSTRAINT "opportunity_applications_candidate_user_id_users_id_fk" FOREIGN KEY ("candidate_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_audit_events" ADD CONSTRAINT "opportunity_audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_audit_events" ADD CONSTRAINT "opportunity_audit_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_audit_events" ADD CONSTRAINT "opportunity_audit_events_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_audit_events" ADD CONSTRAINT "opportunity_audit_events_application_id_opportunity_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."opportunity_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "opportunity_application_notes_application_idx" ON "opportunity_application_notes" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "opportunity_applications_active_candidate_job_uq" ON "opportunity_applications" USING btree ("job_id","candidate_user_id") WHERE "opportunity_applications"."status" <> 'withdrawn';--> statement-breakpoint
CREATE INDEX "opportunity_applications_candidate_idx" ON "opportunity_applications" USING btree ("candidate_user_id","submitted_at");--> statement-breakpoint
CREATE INDEX "opportunity_applications_org_job_status_idx" ON "opportunity_applications" USING btree ("organization_id","job_id","status","submitted_at");--> statement-breakpoint
CREATE INDEX "opportunity_audit_events_org_idx" ON "opportunity_audit_events" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "opportunity_audit_events_application_idx" ON "opportunity_audit_events" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_memberships_org_user_uq" ON "organization_memberships" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "organization_memberships_user_status_idx" ON "organization_memberships" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "organizations_created_by_idx" ON "organizations" USING btree ("created_by");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_opportunity_public_idx" ON "jobs" USING btree ("publication_status","status","is_active","published_at");--> statement-breakpoint
CREATE INDEX "jobs_opportunity_organization_idx" ON "jobs" USING btree ("organization_id","publication_status","created_at");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_publication_status_chk" CHECK ("jobs"."publication_status" IN ('draft', 'published', 'paused', 'closed', 'archived'));--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_required_skills_array_chk" CHECK (jsonb_typeof("jobs"."required_skills") = 'array');--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_preferred_skills_array_chk" CHECK (jsonb_typeof("jobs"."preferred_skills") = 'array');