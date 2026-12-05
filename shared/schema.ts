import {
  pgTable,
  text,
  varchar,
  timestamp,
  json,
  jsonb,
  index,
  uniqueIndex,
  serial,
  integer,
  boolean,
  decimal,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// connect-pg-simple uses this singular table and JSON payload shape.
export const session = pgTable(
  "session",
  {
    sid: varchar("sid").primaryKey().notNull(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { precision: 6 }).notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

export const pendingRegistrations = pgTable(
  "pending_registrations",
  {
    email: varchar("email", { length: 255 }).primaryKey(),
    username: varchar("username", { length: 30 }).notNull(),
    passwordHash: varchar("password_hash", { length: 60 }).notNull(),
    firstName: varchar("first_name", { length: 50 }).notNull(),
    lastName: varchar("last_name", { length: 50 }).notNull(),
    role: varchar("role", { length: 16 }).notNull(),
    otpHash: varchar("otp_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pending_registrations_username_uq").on(table.username),
    index("pending_registrations_expires_idx").on(table.expiresAt),
  ],
);

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("auth_rate_limits_expires_idx").on(table.expiresAt)],
);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().notNull().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  username: varchar("username").unique(), // New username field
  password: varchar("password"), // for local authentication
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").default("user"), // user, creator, admin
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export interface ProfessionalSkill {
  name: string;
  category: string | null;
  description: string | null;
}

export interface ProfessionalExperience {
  title: string;
  organization: string;
  employmentType: string | null;
  location: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string | null;
  evidenceUrl: string | null;
}

export interface ProfessionalEducation {
  institution: string;
  qualification: string;
  fieldOfStudy: string | null;
  startDate: string | null;
  endDate: string | null;
  evidenceUrl: string | null;
}

export interface ProfessionalCertification {
  name: string;
  issuer: string;
  issueDate: string | null;
  expiryDate: string | null;
  credentialId: string | null;
  credentialUrl: string | null;
  evidenceUrl: string | null;
}

export interface ProfessionalProject {
  name: string;
  description: string;
  role: string | null;
  technologies: string[];
  projectUrl: string | null;
  evidenceUrl: string | null;
}

export const professionalProfiles = pgTable(
  "professional_profiles",
  {
    id: serial("id").primaryKey(),
    userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    headline: varchar("headline", { length: 140 }),
    bio: text("bio"),
    avatarUrl: varchar("avatar_url", { length: 2048 }),
    location: varchar("location", { length: 100 }),
    professionalStatus: varchar("professional_status", { length: 32 }),
    specialization: varchar("specialization", { length: 80 }),
    experienceLevel: varchar("experience_level", { length: 24 }),
    isDiscoverable: boolean("is_discoverable").notNull().default(false),
    showSkills: boolean("show_skills").notNull().default(false),
    showExperience: boolean("show_experience").notNull().default(false),
    showEducation: boolean("show_education").notNull().default(false),
    showCertifications: boolean("show_certifications").notNull().default(false),
    showProjects: boolean("show_projects").notNull().default(false),
    contactEmail: varchar("contact_email", { length: 254 }),
    showContactInfo: boolean("show_contact_info").notNull().default(false),
    skills: jsonb("skills").$type<ProfessionalSkill[]>().notNull().default([]),
    skillSearch: text("skill_search").array().notNull().default([]),
    experience: jsonb("experience").$type<ProfessionalExperience[]>().notNull().default([]),
    education: jsonb("education").$type<ProfessionalEducation[]>().notNull().default([]),
    certifications: jsonb("certifications").$type<ProfessionalCertification[]>().notNull().default([]),
    projects: jsonb("projects").$type<ProfessionalProject[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("professional_profiles_user_id_uq").on(table.userId),
    index("professional_profiles_discoverability_idx").on(table.isDiscoverable),
    index("professional_profiles_specialization_idx").on(table.isDiscoverable, table.specialization),
    index("professional_profiles_experience_level_idx").on(table.isDiscoverable, table.experienceLevel),
    index("professional_profiles_location_idx").on(table.isDiscoverable, table.location),
    index("professional_profiles_skills_gin_idx").using("gin", table.skillSearch),
    check("professional_profiles_skills_array_chk", sql`jsonb_typeof(${table.skills}) = 'array'`),
    check("professional_profiles_experience_array_chk", sql`jsonb_typeof(${table.experience}) = 'array'`),
    check("professional_profiles_education_array_chk", sql`jsonb_typeof(${table.education}) = 'array'`),
    check("professional_profiles_certifications_array_chk", sql`jsonb_typeof(${table.certifications}) = 'array'`),
    check("professional_profiles_projects_array_chk", sql`jsonb_typeof(${table.projects}) = 'array'`),
  ],
);

export const organizations = pgTable(
  "organizations",
  {
    id: varchar("id").primaryKey().notNull().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 160 }).notNull(),
    website: varchar("website", { length: 2048 }),
    description: varchar("description", { length: 2000 }),
    industry: varchar("industry", { length: 48 }),
    organizationType: varchar("organization_type", { length: 32 }),
    headquartersCountry: varchar("headquarters_country", { length: 100 }),
    headquartersCity: varchar("headquarters_city", { length: 120 }),
    logoUrl: varchar("logo_url", { length: 2048 }),
    publicProfileEnabled: boolean("public_profile_enabled").notNull().default(false),
    evidenceStatus: varchar("evidence_status", { length: 32 }).notNull().default("unverified"),
    evidenceExpiresAt: timestamp("evidence_expires_at", { withTimezone: true }),
    createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("organizations_created_by_idx").on(table.createdBy),
    check("organizations_evidence_status_chk", sql`${table.evidenceStatus} IN ('unverified', 'submitted', 'under_review', 'more_information_requested', 'verified', 'rejected', 'expired')`),
  ],
);

export const organizationMemberships = pgTable(
  "organization_memberships",
  {
    id: serial("id").primaryKey(),
    organizationId: varchar("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 24 }).notNull().default("employer"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organization_memberships_org_user_uq").on(table.organizationId, table.userId),
    index("organization_memberships_user_status_idx").on(table.userId, table.status),
    check("organization_memberships_role_chk", sql`${table.role} IN ('owner', 'administrator', 'recruiter', 'event_manager', 'content_manager', 'member', 'employer')`),
    check("organization_memberships_status_chk", sql`${table.status} IN ('active', 'revoked')`),
  ],
);

export const organizationInvitationRoles = [
  "administrator",
  "recruiter",
  "event_manager",
  "content_manager",
  "member",
  "employer",
] as const;

export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: varchar("id").primaryKey().notNull().default(sql`gen_random_uuid()`),
    organizationId: varchar("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 254 }).notNull(),
    role: varchar("role", { length: 24 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    invitedBy: varchar("invited_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organization_invitations_token_hash_uq").on(table.tokenHash),
    uniqueIndex("organization_invitations_pending_email_uq")
      .on(table.organizationId, table.email)
      .where(sql`${table.status} = 'pending'`),
    index("organization_invitations_org_status_idx").on(table.organizationId, table.status, table.createdAt),
    index("organization_invitations_expires_idx").on(table.expiresAt),
    check("organization_invitations_role_chk", sql`${table.role} IN ('administrator', 'recruiter', 'event_manager', 'content_manager', 'member', 'employer')`),
    check("organization_invitations_status_chk", sql`${table.status} IN ('pending', 'accepted', 'declined', 'expired', 'revoked', 'superseded')`),
  ],
);

export const organizationEvidenceStatuses = [
  "unverified",
  "submitted",
  "under_review",
  "more_information_requested",
  "verified",
  "rejected",
  "expired",
] as const;

export const organizationEvidenceSubmissionStatuses = [
  "submitted",
  "under_review",
  "more_information_requested",
  "verified",
  "rejected",
  "expired",
  "superseded",
] as const;

export const organizationEvidenceTypes = [
  "business_registration",
  "nonprofit_registration",
  "government_registration",
  "education_affiliation",
  "other",
] as const;

export const organizationEvidenceSubmissions = pgTable(
  "organization_evidence_submissions",
  {
    id: varchar("id").primaryKey().notNull().default(sql`gen_random_uuid()`),
    organizationId: varchar("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    submittedBy: varchar("submitted_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    evidenceType: varchar("evidence_type", { length: 40 }).notNull(),
    issuer: varchar("issuer", { length: 160 }).notNull(),
    referenceCode: varchar("reference_code", { length: 160 }),
    referenceUrl: varchar("reference_url", { length: 2048 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    status: varchar("status", { length: 32 }).notNull().default("submitted"),
    reviewerUserId: varchar("reviewer_user_id").references(() => users.id, { onDelete: "restrict" }),
    reviewNotes: varchar("review_notes", { length: 1000 }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("organization_evidence_org_created_idx").on(table.organizationId, table.createdAt),
    index("organization_evidence_status_created_idx").on(table.status, table.createdAt),
    uniqueIndex("organization_evidence_active_org_uq")
      .on(table.organizationId)
      .where(sql`${table.status} IN ('submitted', 'under_review')`),
    check("organization_evidence_type_chk", sql`${table.evidenceType} IN ('business_registration', 'nonprofit_registration', 'government_registration', 'education_affiliation', 'other')`),
    check("organization_evidence_status_chk", sql`${table.status} IN ('submitted', 'under_review', 'more_information_requested', 'verified', 'rejected', 'expired', 'superseded')`),
  ],
);

// Jobs table
export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  company: varchar("company").notNull(),
  location: varchar("location").notNull(),
  salary: varchar("salary"),
  type: varchar("type").notNull(), // full-time, part-time, contract
  workType: varchar("work_type").notNull(), // remote, onsite, hybrid
  level: varchar("level").notNull(), // entry, mid, senior
  description: text("description").notNull(),
  requirements: text("requirements").notNull(),
  companyLogo: varchar("company_logo"),
  posterId: varchar("poster_id").references(() => users.id),
  status: varchar("status").notNull().default("pending"), // pending, approved, rejected
  rejectionReason: text("rejection_reason"),
  moderatedBy: varchar("moderated_by").references(() => users.id),
  moderatedAt: timestamp("moderated_at"),
  externalLink: varchar("external_link"),
  isActive: boolean("is_active").default(true),
  organizationId: varchar("organization_id").references(() => organizations.id, { onDelete: "restrict" }),
  responsibilities: text("responsibilities").notNull().default(""),
  requiredSkills: jsonb("required_skills").$type<string[]>().notNull().default([]),
  preferredSkills: jsonb("preferred_skills").$type<string[]>().notNull().default([]),
  experienceRequirements: text("experience_requirements").notNull().default(""),
  specialization: varchar("specialization", { length: 80 }),
  applicationDeadline: timestamp("application_deadline", { withTimezone: true }),
  applicationInstructions: text("application_instructions").notNull().default(""),
  publicationStatus: varchar("publication_status", { length: 16 }).notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("jobs_opportunity_public_idx").on(table.publicationStatus, table.status, table.isActive, table.publishedAt),
  index("jobs_opportunity_organization_idx").on(table.organizationId, table.publicationStatus, table.createdAt),
  check("jobs_publication_status_chk", sql`${table.publicationStatus} IN ('draft', 'published', 'paused', 'closed', 'archived')`),
  check("jobs_required_skills_array_chk", sql`jsonb_typeof(${table.requiredSkills}) = 'array'`),
  check("jobs_preferred_skills_array_chk", sql`jsonb_typeof(${table.preferredSkills}) = 'array'`),
]);

export const opportunityApplications = pgTable(
  "opportunity_applications",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull().references(() => jobs.id, { onDelete: "restrict" }),
    organizationId: varchar("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
    candidateUserId: varchar("candidate_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 24 }).notNull().default("submitted"),
    sharedSections: text("shared_sections").array().notNull(),
    sharedProfile: jsonb("shared_profile").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    consentVersion: varchar("consent_version", { length: 32 }).notNull(),
    retentionExpiresAt: timestamp("retention_expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '365 days'`),
    recipientOrganizationName: varchar("recipient_organization_name", { length: 160 }).notNull(),
    opportunityTitle: varchar("opportunity_title", { length: 200 }).notNull(),
    candidateMessage: text("candidate_message"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("opportunity_applications_active_candidate_job_uq")
      .on(table.jobId, table.candidateUserId)
      .where(sql`${table.status} IN ('submitted', 'under_review', 'shortlisted', 'interview')`),
    index("opportunity_applications_candidate_idx").on(table.candidateUserId, table.submittedAt),
    index("opportunity_applications_org_job_status_idx").on(table.organizationId, table.jobId, table.status, table.submittedAt),
    check("opportunity_applications_status_chk", sql`${table.status} IN ('submitted', 'under_review', 'shortlisted', 'interview', 'selected', 'rejected', 'withdrawn')`),
    check("opportunity_applications_sections_array_chk", sql`cardinality(${table.sharedSections}) > 0`),
  ],
);

export const opportunityApplicationNotes = pgTable(
  "opportunity_application_notes",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id").notNull().references(() => opportunityApplications.id, { onDelete: "cascade" }),
    authorUserId: varchar("author_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("opportunity_application_notes_application_idx").on(table.applicationId, table.createdAt)],
);

export const opportunityAuditEvents = pgTable(
  "opportunity_audit_events",
  {
    id: serial("id").primaryKey(),
    actorType: varchar("actor_type", { length: 12 }).notNull().default("user"),
    actorUserId: varchar("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
    organizationId: varchar("organization_id").references(() => organizations.id, { onDelete: "restrict" }),
    jobId: integer("job_id").references(() => jobs.id, { onDelete: "restrict" }),
    applicationId: integer("application_id").references(() => opportunityApplications.id, { onDelete: "set null" }),
    action: varchar("action", { length: 48 }).notNull(),
    details: jsonb("details").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("opportunity_audit_events_org_idx").on(table.organizationId, table.createdAt),
    index("opportunity_audit_events_application_idx").on(table.applicationId, table.createdAt),
    check(
      "opportunity_audit_events_actor_integrity_chk",
      sql`(${table.actorType} = 'user' AND ${table.actorUserId} IS NOT NULL) OR (${table.actorType} = 'system' AND ${table.actorUserId} IS NULL)`,
    ),
  ],
);

// Courses table
export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  description: text("description").notNull(),
  instructorId: varchar("instructor_id").references(() => users.id),
  price: decimal("price", { precision: 10, scale: 2 }),
  isFree: boolean("is_free").default(false),
  duration: integer("duration"), // in hours
  level: varchar("level").notNull(), // beginner, intermediate, advanced
  category: varchar("category").notNull(),
  imageUrl: varchar("image_url"),
  rating: decimal("rating", { precision: 3, scale: 2 }),
  enrollmentCount: integer("enrollment_count").default(0),
  status: varchar("status").notNull().default("pending"), // pending, approved, rejected
  rejectionReason: text("rejection_reason"),
  moderatedBy: varchar("moderated_by").references(() => users.id),
  moderatedAt: timestamp("moderated_at"),
  externalLink: varchar("external_link"),
  isPublished: boolean("is_published").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Content/Articles table
export const content = pgTable("content", {
  id: serial("id").primaryKey(),
  organizationId: varchar("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  title: varchar("title").notNull(),
  description: text("description").notNull(),
  authorId: varchar("author_id").references(() => users.id),
  type: varchar("type").notNull(), // research-paper, article, writeup, walkthrough, video, lab, promotion
  promotionUrl: varchar("promotion_url"), // for LinkedIn, YouTube, etc. links
  category: varchar("category").notNull(),
  content: text("content"), // full content/body
  imageUrl: varchar("image_url"),
  videoUrl: varchar("video_url"),
  views: integer("views").default(0),
  likes: integer("likes").default(0),
  status: varchar("status").notNull().default("pending"), // pending, approved, rejected
  rejectionReason: text("rejection_reason"),
  moderatedBy: varchar("moderated_by").references(() => users.id),
  moderatedAt: timestamp("moderated_at"),
  externalLink: varchar("external_link"),
  isPublished: boolean("is_published").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("content_organization_created_idx").on(table.organizationId, table.createdAt),
]);

// Events table
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  organizationId: varchar("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  title: varchar("title").notNull(),
  description: text("description").notNull(),
  type: varchar("type").notNull(), // hackathon, ctf, bug-bounty, conference, webinar
  location: varchar("location"), // can be virtual
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  prizePool: varchar("prize_pool"),
  registrationUrl: varchar("registration_url"),
  imageUrl: varchar("image_url"),
  organizerId: varchar("organizer_id").references(() => users.id),
  participantCount: integer("participant_count").default(0),
  status: varchar("status").notNull().default("pending"), // pending, approved, rejected
  rejectionReason: text("rejection_reason"),
  moderatedBy: varchar("moderated_by").references(() => users.id),
  moderatedAt: timestamp("moderated_at"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("events_organization_created_idx").on(table.organizationId, table.createdAt),
]);

// News table
export const DEFAULT_NEWS_IS_PUBLISHED = false;

export const news = pgTable("news", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  description: text("description").notNull(),
  content: text("content").notNull(),
  category: varchar("category").notNull(), // breaking, tech, policy, research, alert
  imageUrl: varchar("image_url"),
  author: varchar("author"),
  sourceUrl: varchar("source_url"),
  externalLink: varchar("external_link"),
  isBreaking: boolean("is_breaking").default(false),
  views: integer("views").default(0),
  likes: integer("likes").default(0),
  isPublished: boolean("is_published").default(DEFAULT_NEWS_IS_PUBLISHED),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Profile statistics table for live tracking
export const profileStats = pgTable("profile_stats", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull().unique(),
  profileViews: integer("profile_views").default(0),
  totalTimeSpent: integer("total_time_minutes").default(0), // in minutes
  jobsApplied: integer("jobs_applied").default(0),
  jobsSaved: integer("jobs_saved").default(0),
  coursesEnrolled: integer("courses_enrolled").default(0),
  coursesCompleted: integer("courses_completed").default(0),
  eventsRegistered: integer("events_registered").default(0),
  eventsAttended: integer("events_attended").default(0),
  contentViewed: integer("content_viewed").default(0),
  contentLiked: integer("content_liked").default(0),
  // Creator-specific stats
  totalViews: integer("total_views").default(0),
  totalLikes: integer("total_likes").default(0),
  totalEnrollments: integer("total_enrollments").default(0),
  totalApplications: integer("total_applications").default(0),
  avgRating: decimal("avg_rating", { precision: 3, scale: 2 }).default('0.00'),
  followers: integer("followers").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Live registration tracking table for admin dashboard
export const registrationStats = pgTable("registration_stats", {
  id: serial("id").primaryKey(),
  date: timestamp("date").defaultNow(),
  userRegistrations: integer("user_registrations").default(0),
  creatorRegistrations: integer("creator_registrations").default(0),
  totalActiveUsers: integer("total_active_users").default(0),
  totalActiveCreators: integer("total_active_creators").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// User activity tracking table
export const userActivities = pgTable("user_activities", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  type: varchar("type").notNull(), // course, job, event, content, news
  action: varchar("action").notNull(), // completed, applied, registered, attended, viewed, saved, liked
  targetId: integer("target_id").notNull(), // ID of the target (job id, course id, etc.)
  targetTitle: varchar("target_title").notNull(),
  targetCategory: varchar("target_category"),
  metadata: jsonb("metadata"), // Additional data like rating, time spent, etc.
  createdAt: timestamp("created_at").defaultNow(),
});

// Saved jobs table
export const savedJobs = pgTable("saved_jobs", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  jobId: integer("job_id").references(() => jobs.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  uniqueIndex("saved_jobs_user_job_uq").on(table.userId, table.jobId)
]);

// Course enrollments table
export const courseEnrollments = pgTable("course_enrollments", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  courseId: integer("course_id").references(() => courses.id).notNull(),
  enrolledAt: timestamp("enrolled_at").defaultNow(),
  completedAt: timestamp("completed_at"),
  progress: integer("progress").default(0), // percentage 0-100
  rating: integer("rating"), // 1-5 stars
}, (table) => [
  uniqueIndex("enrollments_user_course_uq").on(table.userId, table.courseId)
]);

// Event registrations table
export const eventRegistrations = pgTable("event_registrations", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  eventId: integer("event_id").references(() => events.id).notNull(),
  registeredAt: timestamp("registered_at").defaultNow(),
  attendedAt: timestamp("attended_at"),
  rating: integer("rating"), // 1-5 stars
}, (table) => [
  uniqueIndex("registrations_user_event_uq").on(table.userId, table.eventId)
]);

// Dashboard sessions for time tracking
export const dashboardSessions = pgTable("dashboard_sessions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  sessionStart: timestamp("session_start").defaultNow(),
  sessionEnd: timestamp("session_end"),
  timeSpentMinutes: integer("time_spent_minutes").default(0),
  page: varchar("page").notNull(), // dashboard, profile, jobs, etc.
  createdAt: timestamp("created_at").defaultNow(),
});

// Moderation actions table
export const moderationActions = pgTable("moderation_actions", {
  id: serial("id").primaryKey(),
  contentType: varchar("content_type").notNull(), // job, course, content, event
  contentId: integer("content_id").notNull(),
  contentTitle: varchar("content_title").notNull(),
  previousStatus: varchar("previous_status").notNull(),
  newStatus: varchar("new_status").notNull(), // approved, rejected
  moderatorId: varchar("moderator_id").references(() => users.id).notNull(),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Advanced Announcements system
export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  message: text("message").notNull(),
  imageUrl: varchar("image_url"),
  videoUrl: varchar("video_url"),
  linkUrl: varchar("link_url"),
  linkText: varchar("link_text"),
  
  // Display type and style
  type: varchar("type").notNull(), // banner, popup, feed, highlight
  style: varchar("style").notNull(), // top_banner, carousel_banner, centered_popup, bottom_corner_toast, news_feed_section, side_panel_news, ticker, spotlight
  priority: varchar("priority").notNull().default("info"), // info, promo, critical
  
  // Audience targeting
  targetAudience: varchar("target_audience").notNull(), // all_creators, all_users, both, specific_users, specific_creators, role_based, tag_based, batch_based
  targetUserIds: text("target_user_ids").array(), // Specific user IDs when targeting individuals
  targetRoles: text("target_roles").array(), // Roles when role-based targeting
  targetTags: text("target_tags").array(), // Tags when tag-based targeting
  targetBatches: text("target_batches").array(), // Batch identifiers
  
  // Status and timing
  status: varchar("status").notNull().default("active"), // active, archived
  displayOrder: integer("display_order").default(0), // For ordering multiple announcements
  startDate: timestamp("start_date").defaultNow(),
  endDate: timestamp("end_date"),
  
  // Analytics
  viewCount: integer("view_count").default(0),
  clickCount: integer("click_count").default(0),
  dismissCount: integer("dismiss_count").default(0),
  
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// User announcement interactions (dismissals, views, clicks)
export const announcementInteractions = pgTable("announcement_interactions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  announcementId: integer("announcement_id").references(() => announcements.id).notNull(),
  
  // Interaction types
  isDismissed: boolean("is_dismissed").default(false),
  isViewed: boolean("is_viewed").default(false),
  isClicked: boolean("is_clicked").default(false),
  
  // Timestamps
  viewedAt: timestamp("viewed_at"),
  dismissedAt: timestamp("dismissed_at"),
  clickedAt: timestamp("clicked_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("announcement_interactions_user_announcement_uq").on(table.userId, table.announcementId)
]);

// Relations

// Profile stats relations
export const profileStatsRelations = relations(profileStats, ({ one }) => ({
  user: one(users, {
    fields: [profileStats.userId],
    references: [users.id],
  }),
}));

export const professionalProfilesRelations = relations(professionalProfiles, ({ one }) => ({
  user: one(users, {
    fields: [professionalProfiles.userId],
    references: [users.id],
  }),
}));

// User activities relations
export const userActivitiesRelations = relations(userActivities, ({ one }) => ({
  user: one(users, {
    fields: [userActivities.userId],
    references: [users.id],
  }),
}));

// Saved jobs relations
export const savedJobsRelations = relations(savedJobs, ({ one }) => ({
  user: one(users, {
    fields: [savedJobs.userId],
    references: [users.id],
  }),
  job: one(jobs, {
    fields: [savedJobs.jobId],
    references: [jobs.id],
  }),
}));

// Course enrollments relations
export const courseEnrollmentsRelations = relations(courseEnrollments, ({ one }) => ({
  user: one(users, {
    fields: [courseEnrollments.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [courseEnrollments.courseId],
    references: [courses.id],
  }),
}));

// Event registrations relations
export const eventRegistrationsRelations = relations(eventRegistrations, ({ one }) => ({
  user: one(users, {
    fields: [eventRegistrations.userId],
    references: [users.id],
  }),
  event: one(events, {
    fields: [eventRegistrations.eventId],
    references: [events.id],
  }),
}));

// Dashboard sessions relations
export const dashboardSessionsRelations = relations(dashboardSessions, ({ one }) => ({
  user: one(users, {
    fields: [dashboardSessions.userId],
    references: [users.id],
  }),
}));

// User relations
// Announcement relations
export const announcementsRelations = relations(announcements, ({ one, many }) => ({
  creator: one(users, {
    fields: [announcements.createdBy],
    references: [users.id],
  }),
  interactions: many(announcementInteractions),
}));

export const announcementInteractionsRelations = relations(announcementInteractions, ({ one }) => ({
  user: one(users, {
    fields: [announcementInteractions.userId],
    references: [users.id],
  }),
  announcement: one(announcements, {
    fields: [announcementInteractions.announcementId],
    references: [announcements.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  profileStats: one(profileStats),
  professionalProfile: one(professionalProfiles),
  activities: many(userActivities),
  savedJobs: many(savedJobs),
  courseEnrollments: many(courseEnrollments),
  eventRegistrations: many(eventRegistrations),
  dashboardSessions: many(dashboardSessions),
  courses: many(courses),
  content: many(content),
  jobs: many(jobs),
  events: many(events),
  announcements: many(announcements),
  announcementInteractions: many(announcementInteractions),
}));

export const jobsRelations = relations(jobs, ({ one }) => ({
  poster: one(users, {
    fields: [jobs.posterId],
    references: [users.id],
  }),
  moderator: one(users, {
    fields: [jobs.moderatedBy],
    references: [users.id],
  }),
}));

export const coursesRelations = relations(courses, ({ one }) => ({
  instructor: one(users, {
    fields: [courses.instructorId],
    references: [users.id],
  }),
  moderator: one(users, {
    fields: [courses.moderatedBy],
    references: [users.id],
  }),
}));

export const contentRelations = relations(content, ({ one }) => ({
  author: one(users, {
    fields: [content.authorId],
    references: [users.id],
  }),
  moderator: one(users, {
    fields: [content.moderatedBy],
    references: [users.id],
  }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  organizer: one(users, {
    fields: [events.organizerId],
    references: [users.id],
  }),
  moderator: one(users, {
    fields: [events.moderatedBy],
    references: [users.id],
  }),
}));

export const moderationActionsRelations = relations(moderationActions, ({ one }) => ({
  moderator: one(users, {
    fields: [moderationActions.moderatorId],
    references: [users.id],
  }),
}));

// Enhanced validation schemas with mandatory fields
export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(5, "Job title must be at least 5 characters").max(200, "Job title too long"),
  company: z.string().min(2, "Company name is required").max(100, "Company name too long"),
  location: z.string().min(2, "Location is required").max(100, "Location too long"),
  salary: z.string().min(1, "Salary/compensation is required (use 'Unpaid' if no compensation)").max(100, "Salary info too long"),
  description: z.string().min(50, "Job description must be at least 50 characters").max(5000, "Description too long"),
  requirements: z.string().min(20, "Requirements must be at least 20 characters").max(3000, "Requirements too long"),
  type: z.enum(["full-time", "part-time", "contract", "internship"], { required_error: "Employment type is required" }),
  workType: z.enum(["remote", "onsite", "hybrid"], { required_error: "Work type is required" }),
  level: z.enum(["entry", "mid", "senior"], { required_error: "Experience level is required" })
});

const baseCourseSchema = createInsertSchema(courses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(5, "Course title must be at least 5 characters").max(200, "Course title too long"),
  description: z.string().min(50, "Course description must be at least 50 characters").max(2000, "Description too long"),
  level: z.enum(["beginner", "intermediate", "advanced"], { required_error: "Course level is required" }),
  category: z.string().min(3, "Category is required").max(50, "Category too long"),
  duration: z.number().min(1, "Duration must be at least 1 hour").max(200, "Duration too long").optional(),
  price: z.string().optional(),
  isFree: z.boolean().optional()
});

export const insertCourseSchema = baseCourseSchema.refine((data) => {
  // If course is not free, price must be provided and not empty/zero
  if (data.isFree === false && (!data.price || data.price === "0" || data.price.trim() === "")) {
    return false;
  }
  return true;
}, {
  message: "Price is required and must be greater than 0 for paid courses",
  path: ["price"]
});

export const insertContentSchema = createInsertSchema(content).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(5, "Content title must be at least 5 characters").max(200, "Content title too long"),
  description: z.string().min(20, "Description must be at least 20 characters").max(500, "Description too long"),
  content: z.string().min(100, "Content body must be at least 100 characters").max(20000, "Content too long").optional(),
  type: z.enum(["research-paper", "article", "writeup", "walkthrough", "video", "lab", "promotion"], { required_error: "Content type is required" }),
  category: z.string().min(3, "Category is required").max(50, "Category too long")
});

export const insertEventSchema = createInsertSchema(events).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(5, "Event title must be at least 5 characters").max(200, "Event title too long"),
  description: z.string().min(50, "Event description must be at least 50 characters").max(2000, "Description too long"),
  type: z.enum(["hackathon", "ctf", "bug-bounty", "conference", "webinar"], { required_error: "Event type is required" }),
  startDate: z.string().min(1, "Start date and time is required"),
  endDate: z.string().min(1, "End date and time is required"),
  location: z.string().optional()
});

const organizationHttpsUrlSchema = z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? null : value,
  z.string().trim().max(2048).url().refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use an HTTPS URL without embedded credentials").nullable().optional(),
);

const organizationEventFieldsSchema = insertEventSchema.pick({
  title: true,
  description: true,
  type: true,
  location: true,
  startDate: true,
  endDate: true,
  prizePool: true,
  registrationUrl: true,
  imageUrl: true,
}).extend({
  registrationUrl: organizationHttpsUrlSchema,
  imageUrl: organizationHttpsUrlSchema,
}).strict();

export const organizationEventCreateSchema = organizationEventFieldsSchema;
export const organizationEventUpdateSchema = organizationEventFieldsSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one organization event field must be provided",
  });

const organizationContentFieldsSchema = insertContentSchema.pick({
  title: true,
  description: true,
  type: true,
  category: true,
  content: true,
  imageUrl: true,
  videoUrl: true,
  promotionUrl: true,
  externalLink: true,
}).extend({
  imageUrl: organizationHttpsUrlSchema,
  videoUrl: organizationHttpsUrlSchema,
  promotionUrl: organizationHttpsUrlSchema,
  externalLink: organizationHttpsUrlSchema,
}).strict();

export const organizationContentCreateSchema = organizationContentFieldsSchema;
export const organizationContentUpdateSchema = organizationContentFieldsSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one organization content field must be provided",
  });

export const insertNewsSchema = createInsertSchema(news).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// New tracking schemas
export const insertProfileStatsSchema = createInsertSchema(profileStats).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertUserActivitySchema = createInsertSchema(userActivities).omit({
  id: true,
  createdAt: true,
});

export const insertSavedJobSchema = createInsertSchema(savedJobs).omit({
  id: true,
  createdAt: true,
});

export const insertCourseEnrollmentSchema = createInsertSchema(courseEnrollments).omit({
  id: true,
  enrolledAt: true,
});

export const insertEventRegistrationSchema = createInsertSchema(eventRegistrations).omit({
  id: true,
  registeredAt: true,
});

export const insertDashboardSessionSchema = createInsertSchema(dashboardSessions).omit({
  id: true,
  createdAt: true,
});

// Admin override schemas - less strict validation for admin users
export const adminInsertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(1, "Job title is required"),
  company: z.string().min(1, "Company name is required"),
  location: z.string().min(1, "Location is required"),
  description: z.string().min(1, "Job description is required"),
  requirements: z.string().min(1, "Requirements are required")
});

export const adminInsertCourseSchema = createInsertSchema(courses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(1, "Course title is required"),
  description: z.string().min(1, "Course description is required"),
  level: z.enum(["beginner", "intermediate", "advanced"]),
  category: z.string().min(1, "Category is required")
});

export const adminInsertContentSchema = createInsertSchema(content).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(1, "Content title is required"),
  description: z.string().min(1, "Description is required"),
  type: z.enum(["research-paper", "article", "writeup", "walkthrough", "video", "lab", "promotion"]),
  category: z.string().min(1, "Category is required")
});

export const adminInsertEventSchema = createInsertSchema(events).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  title: z.string().min(1, "Event title is required"),
  description: z.string().min(1, "Event description is required"),
  type: z.enum(["hackathon", "ctf", "bug-bounty", "conference", "webinar"]),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required")
});

export const insertModerationActionSchema = createInsertSchema(moderationActions).omit({
  id: true,
  createdAt: true,
});

export const insertRegistrationStatsSchema = createInsertSchema(registrationStats).omit({
  id: true,
  createdAt: true,
});

// Type exports for TypeScript
export type RegistrationStats = typeof registrationStats.$inferSelect;

// Announcement schemas
export const announcementStyleSchema = z.enum([
  "top_banner",
  "carousel_banner",
  "centered_popup",
  "bottom_corner_toast",
  "news_feed_section",
  "side_panel_news",
  "ticker",
  "spotlight",
]);
export type AnnouncementStyle = z.infer<typeof announcementStyleSchema>;

export const insertAnnouncementSchema = createInsertSchema(announcements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  viewCount: true,
  clickCount: true,
  dismissCount: true,
}).extend({
  style: announcementStyleSchema,
  targetUserIds: z.array(z.string()).optional(),
  targetRoles: z.array(z.string()).optional(),
  targetTags: z.array(z.string()).optional(),
  targetBatches: z.array(z.string()).optional(),
});

export const insertAnnouncementInteractionSchema = createInsertSchema(announcementInteractions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// User registration schema with password validation
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters")
    .refine((password) => {
      const criteria = [
        /[a-z]/.test(password),
        /[A-Z]/.test(password),
        /[0-9]/.test(password),
        /[^a-zA-Z0-9]/.test(password),
      ];
      const metCriteria = criteria.filter(Boolean).length;
      return metCriteria >= 3;
    }, "Password must meet at least 3 of the following: lowercase letter, uppercase letter, digit, special character"),
  username: z.string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must not exceed 30 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "Username can only contain letters, numbers, underscores, and hyphens"),
  firstName: z.string()
    .min(1, "First name is required")
    .max(50, "First name must not exceed 50 characters"),
  lastName: z.string()
    .min(1, "Last name is required")
    .max(50, "Last name must not exceed 50 characters"),
  email: z.string()
    .email("Invalid email address")
    .max(255, "Email must not exceed 255 characters"),
  role: z.enum(["user", "creator"], { errorMap: () => ({ message: "Role must be 'user' or 'creator'" }) }).default("user"),
});

// Login schema that accepts either email or username
export const loginSchema = z.object({
  emailOrUsername: z.string().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
});

// Password change schema
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters")
    .refine((password) => {
      // OWASP complexity rules: must meet at least 3 of 4 criteria
      const criteria = [
        /[a-z]/.test(password), // lowercase
        /[A-Z]/.test(password), // uppercase  
        /[0-9]/.test(password), // digit
        /[^a-zA-Z0-9]/.test(password), // special character
      ];
      const metCriteria = criteria.filter(Boolean).length;
      return metCriteria >= 3;
    }, "Password must meet at least 3 of the following: lowercase letter, uppercase letter, digit, special character"),
  confirmPassword: z.string().min(1, "Password confirmation is required"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

// Profile update schema
export const profileUpdateSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50, "First name must not exceed 50 characters").optional(),
  lastName: z.string().min(1, "Last name is required").max(50, "Last name must not exceed 50 characters").optional(),
  email: z.string().email("Invalid email address").max(255, "Email must not exceed 255 characters").optional(),
});

const profileDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date");

const optionalProfileText = (maxLength: number) =>
  z.string().trim().max(maxLength).nullable().optional();

const nullableProfileText = (maxLength: number) =>
  z.string().trim().max(maxLength).nullable().default(null);

const httpsUrlSchema = z.string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use a public HTTPS URL without embedded credentials");

const optionalHttpsUrl = httpsUrlSchema.nullable().optional();
const nullableHttpsUrl = httpsUrlSchema.nullable().default(null);

const professionalSkillSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: nullableProfileText(60),
  description: nullableProfileText(300),
}).strict();

const professionalExperienceSchema = z.object({
  title: z.string().trim().min(1).max(120),
  organization: z.string().trim().min(1).max(120),
  employmentType: z.enum(["full-time", "part-time", "contract", "internship", "self-employed", "other"]).nullable().default(null),
  location: nullableProfileText(100),
  startDate: profileDateSchema,
  endDate: profileDateSchema.nullable().default(null),
  isCurrent: z.boolean(),
  description: nullableProfileText(2000),
  evidenceUrl: nullableHttpsUrl,
}).strict().superRefine((entry, context) => {
  if (entry.isCurrent && entry.endDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "Current roles cannot have an end date" });
  }
  if (entry.endDate && entry.endDate < entry.startDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date cannot precede start date" });
  }
});

const professionalEducationSchema = z.object({
  institution: z.string().trim().min(1).max(160),
  qualification: z.string().trim().min(1).max(120),
  fieldOfStudy: nullableProfileText(120),
  startDate: profileDateSchema.nullable().default(null),
  endDate: profileDateSchema.nullable().default(null),
  evidenceUrl: nullableHttpsUrl,
}).strict().superRefine((entry, context) => {
  if (entry.startDate && entry.endDate && entry.endDate < entry.startDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date cannot precede start date" });
  }
});

const professionalCertificationSchema = z.object({
  name: z.string().trim().min(1).max(160),
  issuer: z.string().trim().min(1).max(160),
  issueDate: profileDateSchema.nullable().default(null),
  expiryDate: profileDateSchema.nullable().default(null),
  credentialId: nullableProfileText(160),
  credentialUrl: nullableHttpsUrl,
  evidenceUrl: nullableHttpsUrl,
}).strict().superRefine((entry, context) => {
  if (entry.issueDate && entry.expiryDate && entry.expiryDate < entry.issueDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["expiryDate"], message: "Expiry date cannot precede issue date" });
  }
});

const professionalProjectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(2000),
  role: nullableProfileText(120),
  technologies: z.array(z.string().trim().min(1).max(60)).max(30),
  projectUrl: nullableHttpsUrl,
  evidenceUrl: nullableHttpsUrl,
}).strict();

export const professionalProfileUpdateSchema = z.object({
  headline: optionalProfileText(140),
  bio: optionalProfileText(2000),
  avatarUrl: optionalHttpsUrl,
  location: optionalProfileText(100),
  professionalStatus: z.enum(["student", "early-career", "employed", "open-to-opportunities", "career-switcher", "independent", "other"]).nullable().optional(),
  specialization: optionalProfileText(80),
  experienceLevel: z.enum(["entry", "early-career", "mid", "senior", "lead", "other"]).nullable().optional(),
  isDiscoverable: z.boolean().optional(),
  showSkills: z.boolean().optional(),
  showExperience: z.boolean().optional(),
  showEducation: z.boolean().optional(),
  showCertifications: z.boolean().optional(),
  showProjects: z.boolean().optional(),
  contactEmail: z.string().trim().email().max(254).nullable().optional(),
  showContactInfo: z.boolean().optional(),
  skills: z.array(professionalSkillSchema).max(40).optional(),
  experience: z.array(professionalExperienceSchema).max(40).optional(),
  education: z.array(professionalEducationSchema).max(30).optional(),
  certifications: z.array(professionalCertificationSchema).max(40).optional(),
  projects: z.array(professionalProjectSchema).max(40).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "At least one profile field must be provided",
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  website: z.string().trim().url().max(2048).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Organization website must use HTTPS").optional(),
}).strict();

export const organizationIndustryValues = [
  "application-security",
  "cloud-security",
  "cybersecurity-services",
  "government-defense",
  "identity-access",
  "incident-response",
  "network-security",
  "security-research",
  "security-software",
  "training-education",
  "other",
] as const;

export const organizationTypeValues = [
  "company",
  "nonprofit",
  "government",
  "educational-institution",
  "community-group",
  "other",
] as const;

const nullableOrganizationText = (max: number) => z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? null : value,
  z.string().trim().max(max).refine(
    (value) => !value.includes("\0"),
    "Text contains invalid characters",
  ).nullable(),
);

const nullableHttpsOrganizationUrl = z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? null : value,
  z.string().trim().url().max(2048).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Organization URLs must use HTTPS").nullable(),
);

export const organizationProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(160).refine(
    (value) => !value.includes("\0"),
    "Organization name contains invalid characters",
  ).optional(),
  website: nullableHttpsOrganizationUrl.optional(),
  description: nullableOrganizationText(2000).optional(),
  industry: z.preprocess(
    (value) => typeof value === "string" && !value.trim() ? null : value,
    z.enum(organizationIndustryValues).nullable(),
  ).optional(),
  organizationType: z.preprocess(
    (value) => typeof value === "string" && !value.trim() ? null : value,
    z.enum(organizationTypeValues).nullable(),
  ).optional(),
  headquartersCountry: nullableOrganizationText(100).optional(),
  headquartersCity: nullableOrganizationText(120).optional(),
  logoUrl: nullableHttpsOrganizationUrl.optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "At least one organization profile field must be provided",
});

const nullableEvidenceUrl = z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? null : value,
  z.string().trim().url().max(2048).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Evidence references must use HTTPS").nullable(),
);

const nullableEvidenceText = (max: number) => z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? null : value,
  z.string().trim().max(max).refine(
    (value) => !/[\u0000-\u001f\u007f]/.test(value),
    "Text contains invalid characters",
  ).nullable(),
);

export const organizationEvidenceSubmissionSchema = z.object({
  evidenceType: z.enum(organizationEvidenceTypes),
  issuer: z.string().trim().min(2).max(160).refine(
    (value) => !/[\u0000-\u001f\u007f]/.test(value),
    "Issuer contains invalid characters",
  ),
  referenceCode: nullableEvidenceText(160).optional(),
  referenceUrl: nullableEvidenceUrl.optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();

export const organizationEvidenceReviewSchema = z.object({
  status: z.enum([
    "under_review",
    "more_information_requested",
    "verified",
    "rejected",
    "expired",
  ]),
  reviewNotes: nullableEvidenceText(1000).optional(),
}).strict().refine(
  (input) => !["more_information_requested", "rejected"].includes(input.status) ||
    (typeof input.reviewNotes === "string" && input.reviewNotes.length >= 5),
  { message: "A brief review explanation is required for this decision", path: ["reviewNotes"] },
);

export const organizationInvitationCreateSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  role: z.enum(organizationInvitationRoles),
}).strict();

export const organizationMemberRoleChangeSchema = z.object({
  role: z.enum(organizationInvitationRoles),
}).strict();

export const organizationInvitationTokenSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();

const opportunityText = (min: number, max: number) =>
  z.string().trim().min(min).max(max).refine((value) => !value.includes("\0"), "Text contains invalid characters");

const opportunitySkills = z.array(z.string().trim().min(1).max(80)).max(40)
  .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length, "Skills must be unique");

export const opportunityInputSchema = z.object({
  title: opportunityText(5, 200),
  description: opportunityText(30, 12000),
  responsibilities: z.string().trim().max(8000).default(""),
  requiredSkills: opportunitySkills.default([]),
  preferredSkills: opportunitySkills.default([]),
  experienceRequirements: z.string().trim().max(3000).default(""),
  type: z.enum(["full-time", "part-time", "contract", "internship"]),
  workType: z.enum(["remote", "hybrid", "onsite"]),
  level: z.enum(["entry", "early-career", "mid", "senior", "lead", "other"]),
  location: opportunityText(2, 120),
  salary: z.string().trim().max(160).nullable().default(null),
  applicationDeadline: z.string().date().refine(
    (value) => value >= new Date().toISOString().slice(0, 10),
    "Application deadline must be today or later",
  ).nullable().default(null),
  applicationInstructions: z.string().trim().max(3000).default(""),
  specialization: z.string().trim().max(80).nullable().default(null),
}).strict();

export const opportunityUpdateSchema = opportunityInputSchema.partial().strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one opportunity field to update");

export const opportunityTransitionSchema = z.object({
  status: z.enum(["published", "paused", "closed", "archived"]),
}).strict();

export const applicationSubmissionSchema = z.object({
  sharedSections: z.array(z.enum([
    "headline",
    "bio",
    "location",
    "specialization",
    "experienceLevel",
    "skills",
    "experience",
    "education",
    "certifications",
    "projects",
    "contactEmail",
  ])).min(1).max(11).refine((items) => new Set(items).size === items.length, "Profile sections must be unique"),
  consentAccepted: z.literal(true),
  consentVersion: z.literal("m1.5-v1"),
}).strict();

export const applicationStatusUpdateSchema = z.object({
  status: z.enum(["under_review", "shortlisted", "interview", "selected", "rejected"]),
  candidateMessage: z.string().trim().max(500).nullable().optional(),
}).strict();

export const applicationNoteSchema = z.object({
  body: z.string().trim().min(1).max(2000).refine((value) => !value.includes("\0"), "Note contains invalid characters"),
}).strict();

export type ProfessionalProfile = typeof professionalProfiles.$inferSelect;
export type OwnerProfessionalProfile = Omit<ProfessionalProfile, "skillSearch">;
export type ProfessionalProfileUpdate = z.infer<typeof professionalProfileUpdateSchema>;
export type Organization = typeof organizations.$inferSelect;
export type OrganizationProfileUpdate = z.infer<typeof organizationProfileUpdateSchema>;
export type OrganizationEvidenceSubmissionInput = z.infer<typeof organizationEvidenceSubmissionSchema>;
export type OrganizationEvidenceReviewInput = z.infer<typeof organizationEvidenceReviewSchema>;
export type OrganizationEvidenceSubmission = typeof organizationEvidenceSubmissions.$inferSelect;
export type OrganizationEventCreate = z.infer<typeof organizationEventCreateSchema>;
export type OrganizationEventUpdate = z.infer<typeof organizationEventUpdateSchema>;
export type OrganizationContentCreate = z.infer<typeof organizationContentCreateSchema>;
export type OrganizationContentUpdate = z.infer<typeof organizationContentUpdateSchema>;
export type JobOpportunity = typeof jobs.$inferSelect;
export type OpportunityApplication = typeof opportunityApplications.$inferSelect;
export type OpportunityInput = z.infer<typeof opportunityInputSchema>;

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type InsertJob = z.infer<typeof insertJobSchema>;
export type Course = typeof courses.$inferSelect;
export type InsertCourse = z.infer<typeof insertCourseSchema>;
export type Content = typeof content.$inferSelect;
export type InsertContent = z.infer<typeof insertContentSchema>;
export type Event = typeof events.$inferSelect;
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type News = typeof news.$inferSelect;
export type InsertNews = z.infer<typeof insertNewsSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type LoginRequest = z.infer<typeof loginSchema>;
export type PasswordChangeRequest = z.infer<typeof passwordChangeSchema>;
export type ProfileUpdateRequest = z.infer<typeof profileUpdateSchema>;

// New tracking types
export type ProfileStats = typeof profileStats.$inferSelect;
export type InsertProfileStats = z.infer<typeof insertProfileStatsSchema>;
export type UserActivity = typeof userActivities.$inferSelect;
export type InsertUserActivity = z.infer<typeof insertUserActivitySchema>;
export type SavedJob = typeof savedJobs.$inferSelect;
export type InsertSavedJob = z.infer<typeof insertSavedJobSchema>;
export type CourseEnrollment = typeof courseEnrollments.$inferSelect;
export type InsertCourseEnrollment = z.infer<typeof insertCourseEnrollmentSchema>;
export type EventRegistration = typeof eventRegistrations.$inferSelect;
export type InsertEventRegistration = z.infer<typeof insertEventRegistrationSchema>;
export type DashboardSession = typeof dashboardSessions.$inferSelect;
export type InsertDashboardSession = z.infer<typeof insertDashboardSessionSchema>;
export type ModerationAction = typeof moderationActions.$inferSelect;
export type InsertModerationAction = z.infer<typeof insertModerationActionSchema>;

// Announcement types
export type Announcement = typeof announcements.$inferSelect;
export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;
export type AnnouncementInteraction = typeof announcementInteractions.$inferSelect;
export type InsertAnnouncementInteraction = z.infer<typeof insertAnnouncementInteractionSchema>;
