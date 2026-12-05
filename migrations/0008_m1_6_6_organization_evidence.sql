CREATE TABLE "organization_evidence_submissions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" varchar NOT NULL,
	"submitted_by" varchar NOT NULL,
	"evidence_type" varchar(40) NOT NULL,
	"issuer" varchar(160) NOT NULL,
	"reference_code" varchar(160),
	"reference_url" varchar(2048),
	"expires_at" timestamp with time zone,
	"status" varchar(32) DEFAULT 'submitted' NOT NULL,
	"reviewer_user_id" varchar,
	"review_notes" varchar(1000),
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_evidence_type_chk" CHECK ("organization_evidence_submissions"."evidence_type" IN ('business_registration', 'nonprofit_registration', 'government_registration', 'education_affiliation', 'other')),
	CONSTRAINT "organization_evidence_status_chk" CHECK ("organization_evidence_submissions"."status" IN ('submitted', 'under_review', 'more_information_requested', 'verified', 'rejected', 'expired', 'superseded'))
);
--> statement-breakpoint
ALTER TABLE "organizations" DROP CONSTRAINT "organizations_evidence_status_chk";--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "evidence_status" SET DATA TYPE varchar(32);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "evidence_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organization_evidence_submissions" ADD CONSTRAINT "organization_evidence_submissions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_evidence_submissions" ADD CONSTRAINT "organization_evidence_submissions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_evidence_submissions" ADD CONSTRAINT "organization_evidence_submissions_reviewer_user_id_users_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_evidence_org_created_idx" ON "organization_evidence_submissions" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "organization_evidence_status_created_idx" ON "organization_evidence_submissions" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_evidence_active_org_uq" ON "organization_evidence_submissions" USING btree ("organization_id") WHERE "organization_evidence_submissions"."status" IN ('submitted', 'under_review');--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_evidence_status_chk" CHECK ("organizations"."evidence_status" IN ('unverified', 'submitted', 'under_review', 'more_information_requested', 'verified', 'rejected', 'expired'));