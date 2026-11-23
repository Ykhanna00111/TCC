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
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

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
});

// Events table
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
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
});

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
export const insertAnnouncementSchema = createInsertSchema(announcements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  viewCount: true,
  clickCount: true,
  dismissCount: true,
}).extend({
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
