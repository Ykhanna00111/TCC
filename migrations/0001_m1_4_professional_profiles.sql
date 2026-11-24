CREATE TABLE "professional_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" varchar NOT NULL,
	"headline" varchar(140),
	"bio" text,
	"avatar_url" varchar(2048),
	"location" varchar(100),
	"professional_status" varchar(32),
	"specialization" varchar(80),
	"experience_level" varchar(24),
	"is_discoverable" boolean DEFAULT false NOT NULL,
	"show_skills" boolean DEFAULT false NOT NULL,
	"show_experience" boolean DEFAULT false NOT NULL,
	"show_education" boolean DEFAULT false NOT NULL,
	"show_certifications" boolean DEFAULT false NOT NULL,
	"show_projects" boolean DEFAULT false NOT NULL,
	"contact_email" varchar(254),
	"show_contact_info" boolean DEFAULT false NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"skill_search" text[] DEFAULT '{}' NOT NULL,
	"experience" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"education" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"certifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"projects" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "professional_profiles_skills_array_chk" CHECK (jsonb_typeof("professional_profiles"."skills") = 'array'),
	CONSTRAINT "professional_profiles_experience_array_chk" CHECK (jsonb_typeof("professional_profiles"."experience") = 'array'),
	CONSTRAINT "professional_profiles_education_array_chk" CHECK (jsonb_typeof("professional_profiles"."education") = 'array'),
	CONSTRAINT "professional_profiles_certifications_array_chk" CHECK (jsonb_typeof("professional_profiles"."certifications") = 'array'),
	CONSTRAINT "professional_profiles_projects_array_chk" CHECK (jsonb_typeof("professional_profiles"."projects") = 'array')
);
--> statement-breakpoint
ALTER TABLE "professional_profiles" ADD CONSTRAINT "professional_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "professional_profiles_user_id_uq" ON "professional_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "professional_profiles_discoverability_idx" ON "professional_profiles" USING btree ("is_discoverable");--> statement-breakpoint
CREATE INDEX "professional_profiles_specialization_idx" ON "professional_profiles" USING btree ("is_discoverable","specialization");--> statement-breakpoint
CREATE INDEX "professional_profiles_experience_level_idx" ON "professional_profiles" USING btree ("is_discoverable","experience_level");--> statement-breakpoint
CREATE INDEX "professional_profiles_location_idx" ON "professional_profiles" USING btree ("is_discoverable","location");--> statement-breakpoint
CREATE INDEX "professional_profiles_skills_gin_idx" ON "professional_profiles" USING gin ("skill_search");