import {
  users,
  jobs,
  courses,
  content,
  events,
  news,
  profileStats,
  userActivities,
  savedJobs,
  courseEnrollments,
  eventRegistrations,
  dashboardSessions,
  moderationActions,
  announcements,
  announcementInteractions,
  registrationStats,
  type User,
  type UpsertUser,
  type Job,
  type InsertJob,
  type Course,
  type InsertCourse,
  type Content,
  type InsertContent,
  type Event,
  type InsertEvent,
  type News,
  type InsertNews,
  type InsertUser,
  type ProfileStats,
  type InsertProfileStats,
  type UserActivity,
  type InsertUserActivity,
  type SavedJob,
  type InsertSavedJob,
  type CourseEnrollment,
  type InsertCourseEnrollment,
  type EventRegistration,
  type InsertEventRegistration,
  type DashboardSession,
  type InsertDashboardSession,
  type ModerationAction,
  type InsertModerationAction,
  type Announcement,
  type InsertAnnouncement,
  type AnnouncementInteraction,
  type InsertAnnouncementInteraction,
  type RegistrationStats,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, ilike, sql, or, gte } from "drizzle-orm";
import bcrypt from "bcryptjs";

export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Authentication operations
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmailOrUsername(emailOrUsername: string): Promise<User | undefined>;
  createAccount(userData: InsertUser): Promise<User>;
  authenticateUser(emailOrUsername: string, password: string): Promise<User | undefined>;
  changeUserPassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean>;
  updateUserProfile(userId: string, profileData: { firstName?: string; lastName?: string; email?: string }): Promise<User>;

  // Job operations
  getJobs(filters?: { location?: string; type?: string; level?: string; status?: string; showAll?: boolean }): Promise<Job[]>;
  getJobById(id: number): Promise<Job | undefined>;
  createJob(job: InsertJob): Promise<Job>;
  updateJob(id: number, job: Partial<InsertJob>): Promise<Job>;
  deleteJob(id: number): Promise<void>;
  searchJobs(query: string): Promise<Job[]>;

  // Course operations
  getCourses(filters?: { category?: string; level?: string; isFree?: boolean; status?: string; showAll?: boolean }): Promise<Course[]>;
  getCourseById(id: number): Promise<Course | undefined>;
  createCourse(course: InsertCourse): Promise<Course>;
  updateCourse(id: number, course: Partial<InsertCourse>): Promise<Course>;
  deleteCourse(id: number): Promise<void>;

  // Content operations
  getContent(filters?: { type?: string; category?: string; status?: string; showAll?: boolean }): Promise<Content[]>;
  getContentById(id: number): Promise<Content | undefined>;
  createContent(content: InsertContent): Promise<Content>;
  updateContent(id: number, content: Partial<InsertContent>): Promise<Content>;
  deleteContent(id: number): Promise<void>;
  incrementContentViews(id: number): Promise<void>;
  incrementContentLikes(id: number): Promise<void>;

  // Event operations
  getEvents(filters?: { type?: string; status?: string; showAll?: boolean }): Promise<Event[]>;
  getEventById(id: number): Promise<Event | undefined>;
  createEvent(event: InsertEvent): Promise<Event>;
  updateEvent(id: number, event: Partial<InsertEvent>): Promise<Event>;
  deleteEvent(id: number): Promise<void>;

  // News operations
  getNews(filters?: { category?: string }): Promise<News[]>;
  getNewsById(id: number): Promise<News | undefined>;
  createNews(news: InsertNews): Promise<News>;
  updateNews(id: number, news: Partial<InsertNews>): Promise<News>;
  deleteNews(id: number): Promise<void>;
  incrementNewsViews(id: number): Promise<void>;

  // Profile statistics operations
  getProfileStats(userId: string): Promise<ProfileStats | undefined>;
  createProfileStats(stats: InsertProfileStats): Promise<ProfileStats>;
  updateProfileStats(userId: string, stats: Partial<InsertProfileStats>): Promise<ProfileStats>;
  incrementProfileViews(userId: string): Promise<void>;

  // User activity operations
  getUserActivities(userId: string, limit?: number): Promise<UserActivity[]>;
  createUserActivity(activity: InsertUserActivity): Promise<UserActivity>;
  trackActivity(userId: string, type: string, action: string, targetId: number, targetTitle: string, targetCategory?: string, metadata?: any): Promise<void>;

  // Saved jobs operations
  getSavedJobs(userId: string): Promise<SavedJob[]>;
  saveJob(userId: string, jobId: number): Promise<SavedJob>;
  unsaveJob(userId: string, jobId: number): Promise<void>;
  isJobSaved(userId: string, jobId: number): Promise<boolean>;

  // Course enrollment operations
  getCourseEnrollments(userId: string): Promise<CourseEnrollment[]>;
  enrollInCourse(userId: string, courseId: number): Promise<CourseEnrollment>;
  completeCourse(userId: string, courseId: number, rating?: number): Promise<CourseEnrollment>;
  updateCourseProgress(userId: string, courseId: number, progress: number): Promise<CourseEnrollment>;
  isEnrolledInCourse(userId: string, courseId: number): Promise<boolean>;

  // Event registration operations
  getEventRegistrations(userId: string): Promise<EventRegistration[]>;
  registerForEvent(userId: string, eventId: number): Promise<EventRegistration>;
  attendEvent(userId: string, eventId: number, rating?: number): Promise<EventRegistration>;
  isRegisteredForEvent(userId: string, eventId: number): Promise<boolean>;

  // Dashboard session tracking
  startDashboardSession(userId: string, page: string): Promise<DashboardSession>;
  endDashboardSession(userId: string, sessionId: number): Promise<void>;
  updateSessionTime(sessionId: number, timeSpentMinutes: number): Promise<void>;

  // Moderation operations
  getPendingContent(type?: string): Promise<any[]>;
  approveContent(contentType: string, contentId: number, moderatorId: string): Promise<any>;
  rejectContent(contentType: string, contentId: number, moderatorId: string, rejectionReason: string): Promise<any>;
  getModerationHistory(filters: any, limit: number, offset: number): Promise<ModerationAction[]>;
  getModerationStats(): Promise<any>;
  getCreatorContent(creatorId: string, type?: string, status?: string): Promise<any[]>;

  // Announcement operations
  getAnnouncements(filters?: { status?: string; targetAudience?: string; type?: string }): Promise<Announcement[]>;
  getAnnouncementById(id: number): Promise<Announcement | undefined>;
  createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement>;
  updateAnnouncement(id: number, announcement: Partial<InsertAnnouncement>): Promise<Announcement>;
  deleteAnnouncement(id: number): Promise<void>;
  archiveAnnouncement(id: number): Promise<Announcement>;
  
  // User-targeted announcements
  getAnnouncementsForUser(userId: string): Promise<Announcement[]>;
  getUserAnnouncementInteraction(userId: string, announcementId: number): Promise<AnnouncementInteraction | undefined>;
  markAnnouncementAsViewed(userId: string, announcementId: number): Promise<AnnouncementInteraction>;
  markAnnouncementAsClicked(userId: string, announcementId: number): Promise<AnnouncementInteraction>;
  dismissAnnouncement(userId: string, announcementId: number): Promise<AnnouncementInteraction>;
  getDismissedAnnouncements(userId: string): Promise<Announcement[]>;
  
  // Analytics
  incrementAnnouncementViews(announcementId: number): Promise<void>;
  incrementAnnouncementClicks(announcementId: number): Promise<void>;
  incrementAnnouncementDismissals(announcementId: number): Promise<void>;
  getAnnouncementAnalytics(announcementId: number): Promise<any>;
  
  // Live registration tracking
  getLiveRegistrationStats(): Promise<any>;
  updateRegistrationStats(userRegistrations: number, creatorRegistrations: number): Promise<void>;
  getRecentRegistrations(hours?: number): Promise<any[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations (mandatory for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Authentication operations
  async getUserByEmail(email: string): Promise<User | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUserByEmailOrUsername(emailOrUsername: string): Promise<User | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [user] = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, emailOrUsername),
          eq(users.username, emailOrUsername)
        )
      );
    return user;
  }

  async createAccount(userData: InsertUser): Promise<User> {
    // Hash password with bcrypt
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(userData.password, saltRounds);
    
    const userToInsert = {
      ...userData,
      password: hashedPassword,
    };

    const [user] = await db.insert(users).values(userToInsert).returning();
    return user;
  }

  async authenticateUser(emailOrUsername: string, password: string): Promise<User | undefined> {
    const user = await this.getUserByEmailOrUsername(emailOrUsername);
    if (!user || !user.password) {
      return undefined;
    }

    // Verify password with bcrypt
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (isValidPassword) {
      return user;
    }

    return undefined;
  }

  async changeUserPassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    
    // Get user and verify current password
    const user = await this.getUser(userId);
    if (!user || !user.password) {
      return false;
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      return false;
    }

    // Hash new password
    const saltRounds = 12;
    const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update password in database
    await db
      .update(users)
      .set({ 
        password: hashedNewPassword,
        updatedAt: sql`NOW()`
      })
      .where(eq(users.id, userId));

    return true;
  }

  async updateUserProfile(userId: string, profileData: { firstName?: string; lastName?: string; email?: string }): Promise<User> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    
    const updateData: any = {
      ...profileData,
      updatedAt: sql`NOW()`
    };

    const [updatedUser] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning();

    return updatedUser;
  }

  // Job operations
  async getJobs(filters?: { location?: string; type?: string; level?: string; status?: string; showAll?: boolean }): Promise<Job[]> {
    const conditions = [eq(jobs.isActive, true)];
    
    if (filters?.location && filters.location !== "All Locations" && filters.location !== "all") {
      conditions.push(ilike(jobs.location, `%${filters.location}%`));
    }
    if (filters?.type) {
      conditions.push(eq(jobs.type, filters.type));
    }
    if (filters?.level) {
      conditions.push(eq(jobs.level, filters.level));
    }
    
    // Filter by status for moderation
    if (filters?.status) {
      conditions.push(eq(jobs.status, filters.status));
    } else if (!filters?.showAll) {
      // Default to approved content only
      conditions.push(eq(jobs.status, 'approved'));
    }

    return await db.select().from(jobs).where(and(...conditions)).orderBy(desc(jobs.createdAt));
  }

  async getJobById(id: number): Promise<Job | undefined> {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    return job;
  }

  async createJob(job: InsertJob): Promise<Job> {
    const [newJob] = await db.insert(jobs).values(job).returning();
    return newJob;
  }

  async updateJob(id: number, job: Partial<InsertJob>): Promise<Job> {
    const [updatedJob] = await db
      .update(jobs)
      .set({ ...job, updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();
    return updatedJob;
  }

  async deleteJob(id: number): Promise<void> {
    await db.update(jobs).set({ isActive: false }).where(eq(jobs.id, id));
  }

  async searchJobs(query: string): Promise<Job[]> {
    return await db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.isActive, true),
          ilike(jobs.title, `%${query}%`)
        )
      )
      .orderBy(desc(jobs.createdAt));
  }

  // Course operations
  async getCourses(filters?: { category?: string; level?: string; isFree?: boolean; status?: string; showAll?: boolean }): Promise<Course[]> {
    const conditions = [eq(courses.isPublished, true)];

    if (filters?.category) {
      conditions.push(eq(courses.category, filters.category));
    }
    if (filters?.level) {
      conditions.push(eq(courses.level, filters.level));
    }
    if (filters?.isFree !== undefined) {
      conditions.push(eq(courses.isFree, filters.isFree));
    }
    
    // Filter by status for moderation
    if (filters?.status) {
      conditions.push(eq(courses.status, filters.status));
    } else if (!filters?.showAll) {
      // Default to approved content only
      conditions.push(eq(courses.status, 'approved'));
    }

    return await db.select().from(courses).where(and(...conditions)).orderBy(desc(courses.createdAt));
  }

  async getCourseById(id: number): Promise<Course | undefined> {
    const [course] = await db.select().from(courses).where(eq(courses.id, id));
    return course;
  }

  async createCourse(course: InsertCourse): Promise<Course> {
    const [newCourse] = await db.insert(courses).values(course).returning();
    return newCourse;
  }

  async updateCourse(id: number, course: Partial<InsertCourse>): Promise<Course> {
    const [updatedCourse] = await db
      .update(courses)
      .set({ ...course, updatedAt: new Date() })
      .where(eq(courses.id, id))
      .returning();
    return updatedCourse;
  }

  async deleteCourse(id: number): Promise<void> {
    await db.update(courses).set({ isPublished: false }).where(eq(courses.id, id));
  }

  // Content operations
  async getContent(filters?: { type?: string; category?: string; status?: string; showAll?: boolean }): Promise<Content[]> {
    const conditions = [eq(content.isPublished, true)];

    if (filters?.type) {
      conditions.push(eq(content.type, filters.type));
    }
    if (filters?.category) {
      conditions.push(eq(content.category, filters.category));
    }
    
    // Filter by status for moderation
    if (filters?.status) {
      conditions.push(eq(content.status, filters.status));
    } else if (!filters?.showAll) {
      // Default to approved content only
      conditions.push(eq(content.status, 'approved'));
    }

    return await db.select().from(content).where(and(...conditions)).orderBy(desc(content.createdAt));
  }

  async getContentById(id: number): Promise<Content | undefined> {
    const [contentItem] = await db.select().from(content).where(eq(content.id, id));
    return contentItem;
  }

  async createContent(contentData: InsertContent): Promise<Content> {
    const [newContent] = await db.insert(content).values(contentData).returning();
    return newContent;
  }

  async updateContent(id: number, contentData: Partial<InsertContent>): Promise<Content> {
    const [updatedContent] = await db
      .update(content)
      .set({ ...contentData, updatedAt: new Date() })
      .where(eq(content.id, id))
      .returning();
    return updatedContent;
  }

  async deleteContent(id: number): Promise<void> {
    await db.update(content).set({ isPublished: false }).where(eq(content.id, id));
  }

  async incrementContentViews(id: number): Promise<void> {
    await db
      .update(content)
      .set({ views: sql`${content.views} + 1` })
      .where(eq(content.id, id));
  }

  async incrementContentLikes(id: number): Promise<void> {
    await db
      .update(content)
      .set({ likes: sql`${content.likes} + 1` })
      .where(eq(content.id, id));
  }

  // Event operations
  async getEvents(filters?: { type?: string; status?: string; showAll?: boolean }): Promise<Event[]> {
    const conditions = [eq(events.isActive, true)];

    if (filters?.type) {
      conditions.push(eq(events.type, filters.type));
    }
    
    // Filter by status for moderation
    if (filters?.status) {
      conditions.push(eq(events.status, filters.status));
    } else if (!filters?.showAll) {
      // Default to approved content only
      conditions.push(eq(events.status, 'approved'));
    }

    return await db.select().from(events).where(and(...conditions)).orderBy(desc(events.createdAt));
  }

  async getEventById(id: number): Promise<Event | undefined> {
    const [event] = await db.select().from(events).where(eq(events.id, id));
    return event;
  }

  async createEvent(event: InsertEvent): Promise<Event> {
    const [newEvent] = await db.insert(events).values(event).returning();
    return newEvent;
  }

  async updateEvent(id: number, eventData: Partial<InsertEvent>): Promise<Event> {
    const [updatedEvent] = await db
      .update(events)
      .set({ ...eventData, updatedAt: new Date() })
      .where(eq(events.id, id))
      .returning();
    return updatedEvent;
  }

  async deleteEvent(id: number): Promise<void> {
    await db.update(events).set({ isActive: false }).where(eq(events.id, id));
  }

  // News operations
  async getNews(filters?: { category?: string }): Promise<News[]> {
    const conditions = [eq(news.isPublished, true)];

    if (filters?.category) {
      conditions.push(eq(news.category, filters.category));
    }

    return await db.select().from(news).where(and(...conditions)).orderBy(desc(news.createdAt));
  }

  async getNewsById(id: number): Promise<News | undefined> {
    const [newsItem] = await db.select().from(news).where(eq(news.id, id));
    return newsItem;
  }

  async createNews(newsData: InsertNews): Promise<News> {
    const [newNews] = await db.insert(news).values(newsData).returning();
    return newNews;
  }

  async updateNews(id: number, newsData: Partial<InsertNews>): Promise<News> {
    const [updatedNews] = await db
      .update(news)
      .set({ ...newsData, updatedAt: new Date() })
      .where(eq(news.id, id))
      .returning();
    return updatedNews;
  }

  async deleteNews(id: number): Promise<void> {
    await db.update(news).set({ isPublished: false }).where(eq(news.id, id));
  }

  async incrementNewsViews(id: number): Promise<void> {
    await db
      .update(news)
      .set({ views: sql`${news.views} + 1` })
      .where(eq(news.id, id));
  }

  // Profile statistics operations
  async getProfileStats(userId: string): Promise<ProfileStats | undefined> {
    const [stats] = await db
      .select()
      .from(profileStats)
      .where(eq(profileStats.userId, userId));
    return stats;
  }

  async createProfileStats(stats: InsertProfileStats): Promise<ProfileStats> {
    const [newStats] = await db
      .insert(profileStats)
      .values(stats)
      .returning();
    return newStats;
  }

  async updateProfileStats(userId: string, stats: Partial<InsertProfileStats>): Promise<ProfileStats> {
    const [updatedStats] = await db
      .update(profileStats)
      .set({ ...stats, updatedAt: new Date() })
      .where(eq(profileStats.userId, userId))
      .returning();
    
    if (!updatedStats) {
      // Create if doesn't exist
      return await this.createProfileStats({
        userId,
        ...stats
      } as InsertProfileStats);
    }
    
    return updatedStats;
  }

  async incrementProfileViews(userId: string): Promise<void> {
    await db
      .update(profileStats)
      .set({ 
        profileViews: sql`${profileStats.profileViews} + 1`,
        updatedAt: new Date()
      })
      .where(eq(profileStats.userId, userId));
  }

  // User activity operations
  async getUserActivities(userId: string, limit: number = 20): Promise<UserActivity[]> {
    return await db
      .select()
      .from(userActivities)
      .where(eq(userActivities.userId, userId))
      .orderBy(desc(userActivities.createdAt))
      .limit(limit);
  }

  async createUserActivity(activity: InsertUserActivity): Promise<UserActivity> {
    const [newActivity] = await db
      .insert(userActivities)
      .values(activity)
      .returning();
    return newActivity;
  }

  async trackActivity(userId: string, type: string, action: string, targetId: number, targetTitle: string, targetCategory?: string, metadata?: any): Promise<void> {
    // Create activity record
    await this.createUserActivity({
      userId,
      type,
      action,
      targetId,
      targetTitle,
      targetCategory,
      metadata
    });

    // Update profile stats based on activity
    const currentStats = await this.getProfileStats(userId);
    const updates: Partial<InsertProfileStats> = {};

    switch (type) {
      case 'job':
        if (action === 'applied') {
          updates.jobsApplied = (currentStats?.jobsApplied || 0) + 1;
        } else if (action === 'saved') {
          updates.jobsSaved = (currentStats?.jobsSaved || 0) + 1;
        }
        break;
      case 'course':
        if (action === 'enrolled') {
          updates.coursesEnrolled = (currentStats?.coursesEnrolled || 0) + 1;
        } else if (action === 'completed') {
          updates.coursesCompleted = (currentStats?.coursesCompleted || 0) + 1;
        }
        break;
      case 'event':
        if (action === 'registered') {
          updates.eventsRegistered = (currentStats?.eventsRegistered || 0) + 1;
        } else if (action === 'attended') {
          updates.eventsAttended = (currentStats?.eventsAttended || 0) + 1;
        }
        break;
      case 'content':
        if (action === 'viewed') {
          updates.contentViewed = (currentStats?.contentViewed || 0) + 1;
        } else if (action === 'liked') {
          updates.contentLiked = (currentStats?.contentLiked || 0) + 1;
        }
        break;
    }

    if (Object.keys(updates).length > 0) {
      if (!currentStats) {
        await this.createProfileStats({ userId, ...updates } as InsertProfileStats);
      } else {
        await this.updateProfileStats(userId, updates);
      }
    }
  }

  // Saved jobs operations
  async getSavedJobs(userId: string): Promise<SavedJob[]> {
    return await db
      .select()
      .from(savedJobs)
      .where(eq(savedJobs.userId, userId))
      .orderBy(desc(savedJobs.createdAt));
  }

  async saveJob(userId: string, jobId: number): Promise<SavedJob> {
    const [savedJob] = await db
      .insert(savedJobs)
      .values({ userId, jobId })
      .onConflictDoNothing()
      .returning();
    
    if (savedJob) {
      // Get job details for activity tracking
      const job = await this.getJobById(jobId);
      if (job) {
        await this.trackActivity(userId, 'job', 'saved', jobId, job.title, job.type);
      }
    }
    
    return savedJob;
  }

  async unsaveJob(userId: string, jobId: number): Promise<void> {
    await db
      .delete(savedJobs)
      .where(
        and(
          eq(savedJobs.userId, userId),
          eq(savedJobs.jobId, jobId)
        )
      );
  }

  async isJobSaved(userId: string, jobId: number): Promise<boolean> {
    const [savedJob] = await db
      .select()
      .from(savedJobs)
      .where(
        and(
          eq(savedJobs.userId, userId),
          eq(savedJobs.jobId, jobId)
        )
      )
      .limit(1);
    return !!savedJob;
  }

  // Course enrollment operations
  async getCourseEnrollments(userId: string): Promise<CourseEnrollment[]> {
    return await db
      .select()
      .from(courseEnrollments)
      .where(eq(courseEnrollments.userId, userId))
      .orderBy(desc(courseEnrollments.enrolledAt));
  }

  async enrollInCourse(userId: string, courseId: number): Promise<CourseEnrollment> {
    const [enrollment] = await db
      .insert(courseEnrollments)
      .values({ userId, courseId })
      .onConflictDoNothing()
      .returning();

    if (enrollment) {
      // Get course details for activity tracking
      const course = await this.getCourseById(courseId);
      if (course) {
        await this.trackActivity(userId, 'course', 'enrolled', courseId, course.title, course.category);
      }
    }

    return enrollment;
  }

  async completeCourse(userId: string, courseId: number, rating?: number): Promise<CourseEnrollment> {
    const [completedEnrollment] = await db
      .update(courseEnrollments)
      .set({
        completedAt: new Date(),
        progress: 100,
        rating
      })
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          eq(courseEnrollments.courseId, courseId)
        )
      )
      .returning();

    if (completedEnrollment) {
      // Get course details for activity tracking
      const course = await this.getCourseById(courseId);
      if (course) {
        await this.trackActivity(userId, 'course', 'completed', courseId, course.title, course.category, { rating });
      }
    }

    return completedEnrollment;
  }

  async updateCourseProgress(userId: string, courseId: number, progress: number): Promise<CourseEnrollment> {
    const [updatedEnrollment] = await db
      .update(courseEnrollments)
      .set({ progress })
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          eq(courseEnrollments.courseId, courseId)
        )
      )
      .returning();
    return updatedEnrollment;
  }

  async isEnrolledInCourse(userId: string, courseId: number): Promise<boolean> {
    const [enrollment] = await db
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          eq(courseEnrollments.courseId, courseId)
        )
      )
      .limit(1);
    return !!enrollment;
  }

  // Event registration operations
  async getEventRegistrations(userId: string): Promise<EventRegistration[]> {
    return await db
      .select()
      .from(eventRegistrations)
      .where(eq(eventRegistrations.userId, userId))
      .orderBy(desc(eventRegistrations.registeredAt));
  }

  async registerForEvent(userId: string, eventId: number): Promise<EventRegistration> {
    const [registration] = await db
      .insert(eventRegistrations)
      .values({ userId, eventId })
      .onConflictDoNothing()
      .returning();

    if (registration) {
      // Get event details for activity tracking
      const event = await this.getEventById(eventId);
      if (event) {
        await this.trackActivity(userId, 'event', 'registered', eventId, event.title, event.type);
      }
    }

    return registration;
  }

  async attendEvent(userId: string, eventId: number, rating?: number): Promise<EventRegistration> {
    const [attendedRegistration] = await db
      .update(eventRegistrations)
      .set({
        attendedAt: new Date(),
        rating
      })
      .where(
        and(
          eq(eventRegistrations.userId, userId),
          eq(eventRegistrations.eventId, eventId)
        )
      )
      .returning();

    if (attendedRegistration) {
      // Get event details for activity tracking
      const event = await this.getEventById(eventId);
      if (event) {
        await this.trackActivity(userId, 'event', 'attended', eventId, event.title, event.type, { rating });
      }
    }

    return attendedRegistration;
  }

  async isRegisteredForEvent(userId: string, eventId: number): Promise<boolean> {
    const [registration] = await db
      .select()
      .from(eventRegistrations)
      .where(
        and(
          eq(eventRegistrations.userId, userId),
          eq(eventRegistrations.eventId, eventId)
        )
      )
      .limit(1);
    return !!registration;
  }

  // Dashboard session tracking
  async startDashboardSession(userId: string, page: string): Promise<DashboardSession> {
    const [session] = await db
      .insert(dashboardSessions)
      .values({
        userId,
        page,
        sessionStart: new Date()
      })
      .returning();
    return session;
  }

  async endDashboardSession(userId: string, sessionId: number): Promise<void> {
    await db
      .update(dashboardSessions)
      .set({
        sessionEnd: new Date()
      })
      .where(
        and(
          eq(dashboardSessions.id, sessionId),
          eq(dashboardSessions.userId, userId)
        )
      );
  }

  async updateSessionTime(sessionId: number, timeSpentMinutes: number): Promise<void> {
    await db
      .update(dashboardSessions)
      .set({
        timeSpentMinutes,
        sessionEnd: new Date()
      })
      .where(eq(dashboardSessions.id, sessionId));

    // Update total time in profile stats
    const session = await db
      .select()
      .from(dashboardSessions)
      .where(eq(dashboardSessions.id, sessionId))
      .limit(1);

    if (session[0]) {
      const currentStats = await this.getProfileStats(session[0].userId);
      const newTotalTime = (currentStats?.totalTimeSpent || 0) + timeSpentMinutes;
      
      if (!currentStats) {
        await this.createProfileStats({ 
          userId: session[0].userId, 
          totalTimeSpent: newTotalTime 
        } as InsertProfileStats);
      } else {
        await this.updateProfileStats(session[0].userId, { totalTimeSpent: newTotalTime });
      }
    }
  }

  // Moderation operations
  async getPendingContent(type?: string): Promise<any[]> {
    const allPending = [];
    
    if (!type || type === 'job') {
      const pendingJobs = await db
        .select()
        .from(jobs)
        .where(eq(jobs.status, 'pending'))
        .orderBy(desc(jobs.createdAt));
      allPending.push(...pendingJobs.map(item => ({ ...item, contentType: 'job' })));
    }
    
    if (!type || type === 'course') {
      const pendingCourses = await db
        .select()
        .from(courses)
        .where(eq(courses.status, 'pending'))
        .orderBy(desc(courses.createdAt));
      allPending.push(...pendingCourses.map(item => ({ ...item, contentType: 'course' })));
    }
    
    if (!type || type === 'content') {
      const pendingContent = await db
        .select()
        .from(content)
        .where(eq(content.status, 'pending'))
        .orderBy(desc(content.createdAt));
      allPending.push(...pendingContent.map(item => ({ ...item, contentType: 'content' })));
    }
    
    if (!type || type === 'event') {
      const pendingEvents = await db
        .select()
        .from(events)
        .where(eq(events.status, 'pending'))
        .orderBy(desc(events.createdAt));
      allPending.push(...pendingEvents.map(item => ({ ...item, contentType: 'event' })));
    }
    
    return allPending.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async approveContent(contentType: string, contentId: number, moderatorId: string): Promise<any> {
    let result;
    let contentTitle = '';
    
    const updateData = {
      status: 'approved',
      moderatedBy: moderatorId,
      moderatedAt: new Date(),
      rejectionReason: null
    };
    
    switch (contentType) {
      case 'job':
        const [job] = await db
          .update(jobs)
          .set(updateData)
          .where(eq(jobs.id, contentId))
          .returning();
        result = job;
        contentTitle = job?.title || 'Unknown Job';
        break;
        
      case 'course':
        const [course] = await db
          .update(courses)
          .set(updateData)
          .where(eq(courses.id, contentId))
          .returning();
        result = course;
        contentTitle = course?.title || 'Unknown Course';
        break;
        
      case 'content':
        const [contentItem] = await db
          .update(content)
          .set(updateData)
          .where(eq(content.id, contentId))
          .returning();
        result = contentItem;
        contentTitle = contentItem?.title || 'Unknown Content';
        break;
        
      case 'event':
        const [event] = await db
          .update(events)
          .set(updateData)
          .where(eq(events.id, contentId))
          .returning();
        result = event;
        contentTitle = event?.title || 'Unknown Event';
        break;
        
      default:
        throw new Error(`Unsupported content type: ${contentType}`);
    }
    
    // Log moderation action
    await db.insert(moderationActions).values({
      contentType,
      contentId,
      contentTitle,
      previousStatus: 'pending',
      newStatus: 'approved',
      moderatorId,
    });
    
    return result;
  }

  async rejectContent(contentType: string, contentId: number, moderatorId: string, rejectionReason: string): Promise<any> {
    let result;
    let contentTitle = '';
    
    const updateData = {
      status: 'rejected',
      moderatedBy: moderatorId,
      moderatedAt: new Date(),
      rejectionReason
    };
    
    switch (contentType) {
      case 'job':
        const [job] = await db
          .update(jobs)
          .set(updateData)
          .where(eq(jobs.id, contentId))
          .returning();
        result = job;
        contentTitle = job?.title || 'Unknown Job';
        break;
        
      case 'course':
        const [course] = await db
          .update(courses)
          .set(updateData)
          .where(eq(courses.id, contentId))
          .returning();
        result = course;
        contentTitle = course?.title || 'Unknown Course';
        break;
        
      case 'content':
        const [contentItem] = await db
          .update(content)
          .set(updateData)
          .where(eq(content.id, contentId))
          .returning();
        result = contentItem;
        contentTitle = contentItem?.title || 'Unknown Content';
        break;
        
      case 'event':
        const [event] = await db
          .update(events)
          .set(updateData)
          .where(eq(events.id, contentId))
          .returning();
        result = event;
        contentTitle = event?.title || 'Unknown Event';
        break;
        
      default:
        throw new Error(`Unsupported content type: ${contentType}`);
    }
    
    // Log moderation action
    await db.insert(moderationActions).values({
      contentType,
      contentId,
      contentTitle,
      previousStatus: 'pending',
      newStatus: 'rejected',
      moderatorId,
      rejectionReason,
    });
    
    return result;
  }

  async getModerationHistory(filters: any, limit: number, offset: number): Promise<ModerationAction[]> {
    const conditions = [];
    
    if (filters.contentType) {
      conditions.push(eq(moderationActions.contentType, filters.contentType));
    }
    if (filters.moderatorId) {
      conditions.push(eq(moderationActions.moderatorId, filters.moderatorId));
    }
    
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    
    return await db
      .select()
      .from(moderationActions)
      .where(whereClause)
      .orderBy(desc(moderationActions.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async getModerationStats(): Promise<any> {
    const [jobStats] = await db
      .select({
        pending: sql`COUNT(CASE WHEN status = 'pending' THEN 1 END)`,
        approved: sql`COUNT(CASE WHEN status = 'approved' THEN 1 END)`,
        rejected: sql`COUNT(CASE WHEN status = 'rejected' THEN 1 END)`,
      })
      .from(jobs);
      
    const [courseStats] = await db
      .select({
        pending: sql`COUNT(CASE WHEN status = 'pending' THEN 1 END)`,
        approved: sql`COUNT(CASE WHEN status = 'approved' THEN 1 END)`,
        rejected: sql`COUNT(CASE WHEN status = 'rejected' THEN 1 END)`,
      })
      .from(courses);
      
    const [contentStats] = await db
      .select({
        pending: sql`COUNT(CASE WHEN status = 'pending' THEN 1 END)`,
        approved: sql`COUNT(CASE WHEN status = 'approved' THEN 1 END)`,
        rejected: sql`COUNT(CASE WHEN status = 'rejected' THEN 1 END)`,
      })
      .from(content);
      
    const [eventStats] = await db
      .select({
        pending: sql`COUNT(CASE WHEN status = 'pending' THEN 1 END)`,
        approved: sql`COUNT(CASE WHEN status = 'approved' THEN 1 END)`,
        rejected: sql`COUNT(CASE WHEN status = 'rejected' THEN 1 END)`,
      })
      .from(events);
    
    return {
      jobs: jobStats,
      courses: courseStats,
      content: contentStats,
      events: eventStats,
      totalPending: 
        parseInt(jobStats.pending as string) + 
        parseInt(courseStats.pending as string) + 
        parseInt(contentStats.pending as string) + 
        parseInt(eventStats.pending as string),
    };
  }

  async getCreatorContent(creatorId: string, type?: string, status?: string): Promise<any[]> {
    const allContent = [];
    
    if (!type || type === 'job') {
      const conditions = [eq(jobs.posterId, creatorId)];
      if (status) conditions.push(eq(jobs.status, status));
      
      const creatorJobs = await db
        .select()
        .from(jobs)
        .where(and(...conditions))
        .orderBy(desc(jobs.createdAt));
      allContent.push(...creatorJobs.map(item => ({ ...item, contentType: 'job' })));
    }
    
    if (!type || type === 'course') {
      const conditions = [eq(courses.instructorId, creatorId)];
      if (status) conditions.push(eq(courses.status, status));
      
      const creatorCourses = await db
        .select()
        .from(courses)
        .where(and(...conditions))
        .orderBy(desc(courses.createdAt));
      allContent.push(...creatorCourses.map(item => ({ ...item, contentType: 'course' })));
    }
    
    if (!type || type === 'content') {
      const conditions = [eq(content.authorId, creatorId)];
      if (status) conditions.push(eq(content.status, status));
      
      const creatorContent = await db
        .select()
        .from(content)
        .where(and(...conditions))
        .orderBy(desc(content.createdAt));
      allContent.push(...creatorContent.map(item => ({ ...item, contentType: 'content' })));
    }
    
    if (!type || type === 'event') {
      const conditions = [eq(events.organizerId, creatorId)];
      if (status) conditions.push(eq(events.status, status));
      
      const creatorEvents = await db
        .select()
        .from(events)
        .where(and(...conditions))
        .orderBy(desc(events.createdAt));
      allContent.push(...creatorEvents.map(item => ({ ...item, contentType: 'event' })));
    }
    
    return allContent.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // Announcement operations
  async getAnnouncements(filters?: { status?: string; targetAudience?: string; type?: string }): Promise<Announcement[]> {
    const conditions = [];
    
    if (filters?.status) {
      conditions.push(eq(announcements.status, filters.status));
    } else {
      conditions.push(eq(announcements.status, 'active'));
    }
    
    if (filters?.targetAudience) {
      conditions.push(eq(announcements.targetAudience, filters.targetAudience));
    }
    
    if (filters?.type) {
      conditions.push(eq(announcements.type, filters.type));
    }

    return await db
      .select()
      .from(announcements)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(announcements.displayOrder), desc(announcements.createdAt));
  }

  async getAnnouncementById(id: number): Promise<Announcement | undefined> {
    const [announcement] = await db.select().from(announcements).where(eq(announcements.id, id));
    return announcement;
  }

  async createAnnouncement(announcementData: InsertAnnouncement): Promise<Announcement> {
    const [announcement] = await db.insert(announcements).values(announcementData).returning();
    return announcement;
  }

  async updateAnnouncement(id: number, announcementData: Partial<InsertAnnouncement>): Promise<Announcement> {
    const [updatedAnnouncement] = await db
      .update(announcements)
      .set({ ...announcementData, updatedAt: new Date() })
      .where(eq(announcements.id, id))
      .returning();
    return updatedAnnouncement;
  }

  async deleteAnnouncement(id: number): Promise<void> {
    await db.delete(announcements).where(eq(announcements.id, id));
  }

  async archiveAnnouncement(id: number): Promise<Announcement> {
    const [archivedAnnouncement] = await db
      .update(announcements)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(announcements.id, id))
      .returning();
    return archivedAnnouncement;
  }

  // User-targeted announcements
  async getAnnouncementsForUser(userId: string): Promise<Announcement[]> {
    // Get user to determine role
    const user = await this.getUser(userId);
    if (!user) return [];

    const conditions = [eq(announcements.status, 'active')];
    
    // Add audience targeting conditions
    const audienceConditions = [
      eq(announcements.targetAudience, 'both'),
      eq(announcements.targetAudience, 'all_users'),
    ];

    if (user.role === 'creator') {
      audienceConditions.push(eq(announcements.targetAudience, 'all_creators'));
    }

    // Check for specific user targeting
    audienceConditions.push(sql`${announcements.targetUserIds} @> ARRAY[${userId}]`);

    // Check for role-based targeting
    if (user.role) {
      audienceConditions.push(sql`${announcements.targetRoles} @> ARRAY[${user.role}]::text[]`);
    }

    conditions.push(or(...audienceConditions));

    return await db
      .select()
      .from(announcements)
      .where(and(...conditions))
      .orderBy(desc(announcements.displayOrder), desc(announcements.createdAt));
  }

  async getUserAnnouncementInteraction(userId: string, announcementId: number): Promise<AnnouncementInteraction | undefined> {
    const [interaction] = await db
      .select()
      .from(announcementInteractions)
      .where(and(
        eq(announcementInteractions.userId, userId),
        eq(announcementInteractions.announcementId, announcementId)
      ));
    return interaction;
  }

  async markAnnouncementAsViewed(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const existing = await this.getUserAnnouncementInteraction(userId, announcementId);
    
    if (existing) {
      const [updated] = await db
        .update(announcementInteractions)
        .set({ 
          isViewed: true, 
          viewedAt: new Date(),
          updatedAt: new Date() 
        })
        .where(eq(announcementInteractions.id, existing.id))
        .returning();
      return updated;
    } else {
      const [newInteraction] = await db
        .insert(announcementInteractions)
        .values({
          userId,
          announcementId,
          isViewed: true,
          viewedAt: new Date(),
        })
        .returning();
      return newInteraction;
    }
  }

  async markAnnouncementAsClicked(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const existing = await this.getUserAnnouncementInteraction(userId, announcementId);
    
    if (existing) {
      const [updated] = await db
        .update(announcementInteractions)
        .set({ 
          isClicked: true, 
          clickedAt: new Date(),
          updatedAt: new Date() 
        })
        .where(eq(announcementInteractions.id, existing.id))
        .returning();
      return updated;
    } else {
      const [newInteraction] = await db
        .insert(announcementInteractions)
        .values({
          userId,
          announcementId,
          isClicked: true,
          clickedAt: new Date(),
        })
        .returning();
      return newInteraction;
    }
  }

  async dismissAnnouncement(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const existing = await this.getUserAnnouncementInteraction(userId, announcementId);
    
    if (existing) {
      const [updated] = await db
        .update(announcementInteractions)
        .set({ 
          isDismissed: true, 
          dismissedAt: new Date(),
          updatedAt: new Date() 
        })
        .where(eq(announcementInteractions.id, existing.id))
        .returning();
      return updated;
    } else {
      const [newInteraction] = await db
        .insert(announcementInteractions)
        .values({
          userId,
          announcementId,
          isDismissed: true,
          dismissedAt: new Date(),
        })
        .returning();
      return newInteraction;
    }
  }

  async getDismissedAnnouncements(userId: string): Promise<Announcement[]> {
    const dismissedInteractions = await db
      .select({ announcementId: announcementInteractions.announcementId })
      .from(announcementInteractions)
      .where(and(
        eq(announcementInteractions.userId, userId),
        eq(announcementInteractions.isDismissed, true)
      ));

    if (dismissedInteractions.length === 0) return [];

    const dismissedIds = dismissedInteractions.map((i: any) => i.announcementId);

    return await db
      .select()
      .from(announcements)
      .where(sql`${announcements.id} = ANY(${dismissedIds})`)
      .orderBy(desc(announcements.createdAt));
  }

  // Analytics
  async incrementAnnouncementViews(announcementId: number): Promise<void> {
    await db
      .update(announcements)
      .set({ viewCount: sql`${announcements.viewCount} + 1` })
      .where(eq(announcements.id, announcementId));
  }

  async incrementAnnouncementClicks(announcementId: number): Promise<void> {
    await db
      .update(announcements)
      .set({ clickCount: sql`${announcements.clickCount} + 1` })
      .where(eq(announcements.id, announcementId));
  }

  async incrementAnnouncementDismissals(announcementId: number): Promise<void> {
    await db
      .update(announcements)
      .set({ dismissCount: sql`${announcements.dismissCount} + 1` })
      .where(eq(announcements.id, announcementId));
  }

  async getAnnouncementAnalytics(announcementId: number): Promise<any> {
    const announcement = await this.getAnnouncementById(announcementId);
    if (!announcement) return null;

    const totalInteractions = await db
      .select({
        totalViews: sql<number>`COUNT(CASE WHEN ${announcementInteractions.isViewed} THEN 1 END)`,
        totalClicks: sql<number>`COUNT(CASE WHEN ${announcementInteractions.isClicked} THEN 1 END)`,
        totalDismissals: sql<number>`COUNT(CASE WHEN ${announcementInteractions.isDismissed} THEN 1 END)`,
        uniqueUsers: sql<number>`COUNT(DISTINCT ${announcementInteractions.userId})`,
      })
      .from(announcementInteractions)
      .where(eq(announcementInteractions.announcementId, announcementId));

    return {
      announcement,
      analytics: {
        viewCount: announcement.viewCount,
        clickCount: announcement.clickCount,
        dismissCount: announcement.dismissCount,
        ...totalInteractions[0],
        clickThroughRate: totalInteractions[0].totalViews > 0 
          ? ((totalInteractions[0].totalClicks / totalInteractions[0].totalViews) * 100).toFixed(2)
          : '0.00',
        dismissalRate: totalInteractions[0].totalViews > 0 
          ? ((totalInteractions[0].totalDismissals / totalInteractions[0].totalViews) * 100).toFixed(2)
          : '0.00',
      }
    };
  }

  // Live registration tracking implementation
  async getLiveRegistrationStats(): Promise<any> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Get registrations from today
    const todayRegistrations = await db.select().from(users).where(
      gte(users.createdAt, today)
    );
    
    const userRegistrations = todayRegistrations.filter(u => u.role === 'user').length;
    const creatorRegistrations = todayRegistrations.filter(u => u.role === 'creator').length;
    
    // Get total counts
    const totalUsers = await db.select({ count: sql<number>`count(*)` }).from(users).where(eq(users.role, 'user'));
    const totalCreators = await db.select({ count: sql<number>`count(*)` }).from(users).where(eq(users.role, 'creator'));
    
    return {
      todayUserRegistrations: userRegistrations,
      todayCreatorRegistrations: creatorRegistrations,
      totalUsers: totalUsers[0]?.count || 0,
      totalCreators: totalCreators[0]?.count || 0,
      totalRegistrations: todayRegistrations.length
    };
  }

  async updateRegistrationStats(userRegistrations: number, creatorRegistrations: number): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // This could be implemented as a background job to track daily stats
    // For now, we'll calculate real-time stats in getLiveRegistrationStats
  }

  async getRecentRegistrations(hours: number = 24): Promise<any[]> {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    const recentRegistrations = await db.select({
      id: users.id,
      email: users.email,
      username: users.username,
      role: users.role,
      createdAt: users.createdAt
    }).from(users).where(
      gte(users.createdAt, cutoffTime)
    ).orderBy(desc(users.createdAt));
    
    return recentRegistrations;
  }
}

export const storage = new DatabaseStorage();