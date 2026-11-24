import {
  users,
  jobs,
  courses,
  content,
  events,
  news,
  profileStats,
  professionalProfiles,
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
  type ProfessionalProfile,
  type ProfessionalProfileUpdate,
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
import { eq, desc, and, ilike, sql, or, gte, notInArray } from "drizzle-orm";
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
  getProfessionalProfile(userId: string): Promise<ProfessionalProfile | undefined>;
  updateProfessionalProfile(userId: string, profileData: ProfessionalProfileUpdate): Promise<ProfessionalProfile>;
  getPublicProfessionalProfile(userId: string): Promise<ProfessionalProfileWithOwner | undefined>;
  searchPublicProfessionalProfiles(filters: ProfessionalProfileSearchFilters): Promise<ProfessionalProfileWithOwner[]>;

  // Job operations
  getJobs(filters?: { location?: string; type?: string; level?: string; status?: string; showAll?: boolean }): Promise<Job[]>;
  getJobById(id: number): Promise<Job | undefined>;
  createJob(job: InsertJob): Promise<Job>;
  updateJob(id: number, job: Partial<InsertJob>): Promise<Job>;
  deleteJob(id: number): Promise<void>;
  searchJobs(query: string, showAll?: boolean): Promise<Job[]>;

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
  getNews(filters?: { category?: string; showAll?: boolean }): Promise<News[]>;
  getNewsById(id: number): Promise<News | undefined>;
  createNews(news: InsertNews): Promise<News>;
  updateNews(id: number, news: Partial<InsertNews>): Promise<News>;
  deleteNews(id: number): Promise<void>;
  incrementNewsViews(id: number): Promise<void>;
  incrementNewsLikes(id: number): Promise<void>;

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
  updateSessionTime(userId: string, sessionId: number, timeSpentMinutes: number): Promise<void>;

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

export interface ProfessionalProfileSearchFilters {
  query?: string;
  skill?: string;
  specialization?: string;
  experienceLevel?: string;
  location?: string;
  limit: number;
}

export type ProfessionalProfileWithOwner = ProfessionalProfile &
  Pick<User, "firstName" | "lastName">;

class MemStorage implements IStorage {
  private users: Map<string, User> = new Map();
  private usersByEmail: Map<string, User> = new Map();
  private usersByUsername: Map<string, User> = new Map();
  private jobs: Map<number, Job> = new Map();
  private courses: Map<number, Course> = new Map();
  private contentItems: Map<number, Content> = new Map();
  private events: Map<number, Event> = new Map();
  private newsItems: Map<number, News> = new Map();
  private profileStatsMap: Map<string, ProfileStats> = new Map();
  private professionalProfilesMap: Map<string, ProfessionalProfile> = new Map();
  private userActivitiesMap: Map<string, UserActivity[]> = new Map();
  private savedJobsMap: Map<string, Set<number>> = new Map();
  private courseEnrollmentsMap: Map<string, Map<number, CourseEnrollment>> = new Map();
  private eventRegistrationsMap: Map<string, Map<number, EventRegistration>> = new Map();
  private dashboardSessionsMap: Map<number, DashboardSession> = new Map();
  private moderationActionsArr: ModerationAction[] = [];
  private announcementsMap: Map<number, Announcement> = new Map();
  private announcementInteractionsMap: Map<string, Map<number, AnnouncementInteraction>> = new Map();
  
  private nextJobId = 1;
  private nextCourseId = 1;
  private nextContentId = 1;
  private nextEventId = 1;
  private nextNewsId = 1;
  private nextSessionId = 1;
  private nextModerationId = 1;
  private nextAnnouncementId = 1;
  private nextProfileStatsId = 1;

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const existingUser = this.users.get(userData.id!);
    const user: User = {
      ...existingUser,
      ...userData,
      updatedAt: new Date(),
      createdAt: existingUser?.createdAt || new Date(),
    } as User;
    
    this.users.set(user.id, user);
    if (user.email) this.usersByEmail.set(user.email, user);
    if (user.username) this.usersByUsername.set(user.username, user);
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return this.usersByEmail.get(email);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return this.usersByUsername.get(username);
  }

  async getUserByEmailOrUsername(emailOrUsername: string): Promise<User | undefined> {
    return this.usersByEmail.get(emailOrUsername) || this.usersByUsername.get(emailOrUsername);
  }

  async createAccount(userData: InsertUser): Promise<User> {
    const hashedPassword = await bcrypt.hash(userData.password, 12);
    const user: User = {
      id: 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
      ...userData,
      password: hashedPassword,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as User;
    
    this.users.set(user.id, user);
    if (user.email) this.usersByEmail.set(user.email, user);
    if (user.username) this.usersByUsername.set(user.username, user);
    return user;
  }

  async authenticateUser(emailOrUsername: string, password: string): Promise<User | undefined> {
    const user = await this.getUserByEmailOrUsername(emailOrUsername);
    if (!user || !user.password) return undefined;
    
    const isValid = await bcrypt.compare(password, user.password);
    return isValid ? user : undefined;
  }

  async changeUserPassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user || !user.password) return false;
    
    const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentValid) return false;
    
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);
    user.password = hashedNewPassword;
    user.updatedAt = new Date();
    this.users.set(userId, user);
    return true;
  }

  async updateUserProfile(userId: string, profileData: { firstName?: string; lastName?: string; email?: string }): Promise<User> {
    const user = this.users.get(userId);
    if (!user) throw new Error('User not found');
    
    const oldEmail = user.email;
    Object.assign(user, profileData, { updatedAt: new Date() });
    
    if (profileData.email && profileData.email !== oldEmail) {
      if (oldEmail) this.usersByEmail.delete(oldEmail);
      this.usersByEmail.set(profileData.email, user);
    }
    
    this.users.set(userId, user);
    return user;
  }

  async getProfessionalProfile(userId: string): Promise<ProfessionalProfile | undefined> {
    return this.professionalProfilesMap.get(userId);
  }

  async updateProfessionalProfile(
    userId: string,
    profileData: ProfessionalProfileUpdate,
  ): Promise<ProfessionalProfile> {
    if (!this.users.has(userId)) throw new Error("User not found");
    const existing = this.professionalProfilesMap.get(userId);
    const now = new Date();
    const profile: ProfessionalProfile = {
      id: existing?.id ?? this.professionalProfilesMap.size + 1,
      userId,
      headline: null,
      bio: null,
      avatarUrl: null,
      location: null,
      professionalStatus: null,
      specialization: null,
      experienceLevel: null,
      isDiscoverable: false,
      showSkills: false,
      showExperience: false,
      showEducation: false,
      showCertifications: false,
      showProjects: false,
      contactEmail: null,
      showContactInfo: false,
      skills: [],
      skillSearch: [],
      experience: [],
      education: [],
      certifications: [],
      projects: [],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...existing,
      ...profileData,
      ...(profileData.skills
        ? { skillSearch: profileData.skills.map((skill) => skill.name.toLowerCase()) }
        : {}),
    };
    this.professionalProfilesMap.set(userId, profile);
    return profile;
  }

  async getPublicProfessionalProfile(userId: string): Promise<ProfessionalProfileWithOwner | undefined> {
    const profile = this.professionalProfilesMap.get(userId);
    const user = this.users.get(userId);
    if (!profile?.isDiscoverable || !user) return undefined;
    return { ...profile, firstName: user.firstName, lastName: user.lastName };
  }

  async searchPublicProfessionalProfiles(
    filters: ProfessionalProfileSearchFilters,
  ): Promise<ProfessionalProfileWithOwner[]> {
    const query = filters.query?.toLowerCase();
    const skill = filters.skill?.toLowerCase();
    const specialization = filters.specialization?.toLowerCase();
    const location = filters.location?.toLowerCase();
    return Array.from(this.professionalProfilesMap.values())
      .filter((profile) => profile.isDiscoverable)
      .map((profile) => {
        const user = this.users.get(profile.userId);
        return user ? { ...profile, firstName: user.firstName, lastName: user.lastName } : undefined;
      })
      .filter((profile): profile is ProfessionalProfileWithOwner => Boolean(profile))
      .filter((profile) => {
        if (filters.experienceLevel && profile.experienceLevel !== filters.experienceLevel) return false;
        if (specialization && !profile.specialization?.toLowerCase().includes(specialization)) return false;
        if (location && !profile.location?.toLowerCase().includes(location)) return false;
        if (skill && (!profile.showSkills || !profile.skillSearch.includes(skill))) return false;
        if (query) {
          const publicText = [
            profile.firstName,
            profile.lastName,
            profile.headline,
            profile.bio,
            profile.location,
            profile.specialization,
            ...(profile.showSkills ? profile.skills.map((entry) => entry.name) : []),
          ].join(" ").toLowerCase();
          if (!publicText.includes(query)) return false;
        }
        return true;
      })
      .slice(0, Math.max(1, Math.min(filters.limit, 50)));
  }

  async getJobs(filters?: { location?: string; type?: string; level?: string; status?: string; showAll?: boolean }): Promise<Job[]> {
    let jobs = Array.from(this.jobs.values()).filter(j => j.isActive);
    
    if (filters?.status) {
      jobs = jobs.filter(j => j.status === filters.status);
    } else if (!filters?.showAll) {
      jobs = jobs.filter(j => j.status === 'approved');
    }
    
    if (filters?.location && filters.location !== "All Locations" && filters.location !== "all") {
      jobs = jobs.filter(j => j.location?.toLowerCase().includes(filters.location!.toLowerCase()));
    }
    if (filters?.type) jobs = jobs.filter(j => j.type === filters.type);
    if (filters?.level) jobs = jobs.filter(j => j.level === filters.level);
    
    return jobs.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getJobById(id: number): Promise<Job | undefined> {
    return this.jobs.get(id);
  }

  async createJob(job: InsertJob): Promise<Job> {
    const newJob: Job = {
      ...job,
      id: this.nextJobId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Job;
    this.jobs.set(newJob.id, newJob);
    return newJob;
  }

  async updateJob(id: number, job: Partial<InsertJob>): Promise<Job> {
    const existing = this.jobs.get(id);
    if (!existing) throw new Error('Job not found');
    const updated = { ...existing, ...job, updatedAt: new Date() };
    this.jobs.set(id, updated);
    return updated;
  }

  async deleteJob(id: number): Promise<void> {
    const job = this.jobs.get(id);
    if (job) {
      job.isActive = false;
      this.jobs.set(id, job);
    }
  }

  async searchJobs(query: string, showAll = false): Promise<Job[]> {
    return Array.from(this.jobs.values())
      .filter(j =>
        j.isActive &&
        (showAll || j.status === "approved") &&
        j.title?.toLowerCase().includes(query.toLowerCase()),
      )
      .sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getCourses(filters?: { category?: string; level?: string; isFree?: boolean; status?: string; showAll?: boolean }): Promise<Course[]> {
    let courses = Array.from(this.courses.values()).filter(c => c.isPublished);
    
    if (filters?.status) {
      courses = courses.filter(c => c.status === filters.status);
    } else if (!filters?.showAll) {
      courses = courses.filter(c => c.status === 'approved');
    }
    
    if (filters?.category) courses = courses.filter(c => c.category === filters.category);
    if (filters?.level) courses = courses.filter(c => c.level === filters.level);
    if (filters?.isFree !== undefined) courses = courses.filter(c => c.isFree === filters.isFree);
    
    return courses.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getCourseById(id: number): Promise<Course | undefined> {
    return this.courses.get(id);
  }

  async createCourse(course: InsertCourse): Promise<Course> {
    const newCourse: Course = {
      ...course,
      id: this.nextCourseId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Course;
    this.courses.set(newCourse.id, newCourse);
    return newCourse;
  }

  async updateCourse(id: number, course: Partial<InsertCourse>): Promise<Course> {
    const existing = this.courses.get(id);
    if (!existing) throw new Error('Course not found');
    const updated = { ...existing, ...course, updatedAt: new Date() };
    this.courses.set(id, updated);
    return updated;
  }

  async deleteCourse(id: number): Promise<void> {
    const course = this.courses.get(id);
    if (course) {
      course.isPublished = false;
      this.courses.set(id, course);
    }
  }

  async getContent(filters?: { type?: string; category?: string; status?: string; showAll?: boolean }): Promise<Content[]> {
    let content = Array.from(this.contentItems.values()).filter(c => c.isPublished);
    
    if (filters?.status) {
      content = content.filter(c => c.status === filters.status);
    } else if (!filters?.showAll) {
      content = content.filter(c => c.status === 'approved');
    }
    
    if (filters?.type) content = content.filter(c => c.type === filters.type);
    if (filters?.category) content = content.filter(c => c.category === filters.category);
    
    return content.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getContentById(id: number): Promise<Content | undefined> {
    return this.contentItems.get(id);
  }

  async createContent(contentData: InsertContent): Promise<Content> {
    const newContent: Content = {
      ...contentData,
      id: this.nextContentId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Content;
    this.contentItems.set(newContent.id, newContent);
    return newContent;
  }

  async updateContent(id: number, contentData: Partial<InsertContent>): Promise<Content> {
    const existing = this.contentItems.get(id);
    if (!existing) throw new Error('Content not found');
    const updated = { ...existing, ...contentData, updatedAt: new Date() };
    this.contentItems.set(id, updated);
    return updated;
  }

  async deleteContent(id: number): Promise<void> {
    const content = this.contentItems.get(id);
    if (content) {
      content.isPublished = false;
      this.contentItems.set(id, content);
    }
  }

  async incrementContentViews(id: number): Promise<void> {
    const content = this.contentItems.get(id);
    if (content) {
      content.views = (content.views || 0) + 1;
      this.contentItems.set(id, content);
    }
  }

  async incrementContentLikes(id: number): Promise<void> {
    const content = this.contentItems.get(id);
    if (content) {
      content.likes = (content.likes || 0) + 1;
      this.contentItems.set(id, content);
    }
  }

  async getEvents(filters?: { type?: string; status?: string; showAll?: boolean }): Promise<Event[]> {
    let events = Array.from(this.events.values()).filter(e => e.isActive);
    
    if (filters?.status) {
      events = events.filter(e => e.status === filters.status);
    } else if (!filters?.showAll) {
      events = events.filter(e => e.status === 'approved');
    }
    
    if (filters?.type) events = events.filter(e => e.type === filters.type);
    
    return events.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getEventById(id: number): Promise<Event | undefined> {
    return this.events.get(id);
  }

  async createEvent(event: InsertEvent): Promise<Event> {
    const newEvent: Event = {
      ...event,
      startDate: new Date(event.startDate),
      endDate: new Date(event.endDate),
      id: this.nextEventId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Event;
    this.events.set(newEvent.id, newEvent);
    return newEvent;
  }

  async updateEvent(id: number, eventData: Partial<InsertEvent>): Promise<Event> {
    const existing = this.events.get(id);
    if (!existing) throw new Error('Event not found');
    const dateOverrides: Partial<Event> = {};
    if (eventData.startDate) dateOverrides.startDate = new Date(eventData.startDate);
    if (eventData.endDate) dateOverrides.endDate = new Date(eventData.endDate);
    const updated: Event = { ...existing, ...eventData, ...dateOverrides, updatedAt: new Date() } as Event;
    this.events.set(id, updated);
    return updated;
  }

  async deleteEvent(id: number): Promise<void> {
    const event = this.events.get(id);
    if (event) {
      event.isActive = false;
      this.events.set(id, event);
    }
  }

  async getNews(filters?: { category?: string; showAll?: boolean }): Promise<News[]> {
    let news = Array.from(this.newsItems.values()).filter(
      (item) => filters?.showAll || item.isPublished,
    );
    if (filters?.category) news = news.filter(n => n.category === filters.category);
    return news.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getNewsById(id: number): Promise<News | undefined> {
    return this.newsItems.get(id);
  }

  async createNews(newsData: InsertNews): Promise<News> {
    const newNews: News = {
      ...newsData,
      id: this.nextNewsId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as News;
    this.newsItems.set(newNews.id, newNews);
    return newNews;
  }

  async updateNews(id: number, newsData: Partial<InsertNews>): Promise<News> {
    const existing = this.newsItems.get(id);
    if (!existing) throw new Error('News not found');
    const updated = { ...existing, ...newsData, updatedAt: new Date() };
    this.newsItems.set(id, updated);
    return updated;
  }

  async deleteNews(id: number): Promise<void> {
    const news = this.newsItems.get(id);
    if (news) {
      news.isPublished = false;
      this.newsItems.set(id, news);
    }
  }

  async incrementNewsViews(id: number): Promise<void> {
    const news = this.newsItems.get(id);
    if (news) {
      news.views = (news.views || 0) + 1;
      this.newsItems.set(id, news);
    }
  }

  async incrementNewsLikes(id: number): Promise<void> {
    const news = this.newsItems.get(id);
    if (news) {
      news.likes = (news.likes || 0) + 1;
      this.newsItems.set(id, news);
    }
  }

  async getProfileStats(userId: string): Promise<ProfileStats | undefined> {
    return this.profileStatsMap.get(userId);
  }

  async createProfileStats(stats: InsertProfileStats): Promise<ProfileStats> {
    const newStats: ProfileStats = {
      ...stats,
      id: this.nextProfileStatsId++,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as ProfileStats;
    this.profileStatsMap.set(stats.userId!, newStats);
    return newStats;
  }

  async updateProfileStats(userId: string, stats: Partial<InsertProfileStats>): Promise<ProfileStats> {
    const existing = this.profileStatsMap.get(userId);
    if (existing) {
      const updated = { ...existing, ...stats, updatedAt: new Date() };
      this.profileStatsMap.set(userId, updated);
      return updated;
    }
    return this.createProfileStats({ userId, ...stats } as InsertProfileStats);
  }

  async incrementProfileViews(userId: string): Promise<void> {
    const stats = this.profileStatsMap.get(userId);
    if (stats) {
      stats.profileViews = (stats.profileViews || 0) + 1;
      stats.updatedAt = new Date();
      this.profileStatsMap.set(userId, stats);
    }
  }

  async getUserActivities(userId: string, limit: number = 20): Promise<UserActivity[]> {
    const activities = this.userActivitiesMap.get(userId) || [];
    return activities.slice(0, limit);
  }

  async createUserActivity(activity: InsertUserActivity): Promise<UserActivity> {
    const newActivity: UserActivity = {
      ...activity,
      id: Date.now(),
      createdAt: new Date(),
    } as UserActivity;
    
    const userActivities = this.userActivitiesMap.get(activity.userId!) || [];
    userActivities.unshift(newActivity);
    this.userActivitiesMap.set(activity.userId!, userActivities);
    return newActivity;
  }

  async trackActivity(userId: string, type: string, action: string, targetId: number, targetTitle: string, targetCategory?: string, metadata?: any): Promise<void> {
    await this.createUserActivity({
      userId,
      type,
      action,
      targetId,
      targetTitle,
      targetCategory,
      metadata
    });
  }

  async getSavedJobs(userId: string): Promise<SavedJob[]> {
    const savedJobIds = this.savedJobsMap.get(userId) || new Set();
    const savedJobs: SavedJob[] = [];
    for (const jobId of Array.from(savedJobIds)) {
      savedJobs.push({
        id: Date.now() + jobId,
        userId,
        jobId,
        createdAt: new Date(),
      });
    }
    return savedJobs;
  }

  async saveJob(userId: string, jobId: number): Promise<SavedJob> {
    const savedJobs = this.savedJobsMap.get(userId) || new Set();
    savedJobs.add(jobId);
    this.savedJobsMap.set(userId, savedJobs);
    return {
      id: Date.now(),
      userId,
      jobId,
      createdAt: new Date(),
    };
  }

  async unsaveJob(userId: string, jobId: number): Promise<void> {
    const savedJobs = this.savedJobsMap.get(userId);
    if (savedJobs) {
      savedJobs.delete(jobId);
    }
  }

  async isJobSaved(userId: string, jobId: number): Promise<boolean> {
    const savedJobs = this.savedJobsMap.get(userId);
    return savedJobs ? savedJobs.has(jobId) : false;
  }

  async getCourseEnrollments(userId: string): Promise<CourseEnrollment[]> {
    const enrollments = this.courseEnrollmentsMap.get(userId);
    return enrollments ? Array.from(enrollments.values()) : [];
  }

  async enrollInCourse(userId: string, courseId: number): Promise<CourseEnrollment> {
    const enrollment: CourseEnrollment = {
      id: Date.now(),
      userId,
      courseId,
      enrolledAt: new Date(),
      progress: 0,
      completedAt: null,
      rating: null,
    };
    
    const userEnrollments = this.courseEnrollmentsMap.get(userId) || new Map();
    userEnrollments.set(courseId, enrollment);
    this.courseEnrollmentsMap.set(userId, userEnrollments);
    return enrollment;
  }

  async completeCourse(userId: string, courseId: number, rating?: number): Promise<CourseEnrollment> {
    const userEnrollments = this.courseEnrollmentsMap.get(userId);
    const enrollment = userEnrollments?.get(courseId);
    if (!enrollment) throw new Error('Enrollment not found');
    
    enrollment.completedAt = new Date();
    enrollment.progress = 100;
    if (rating) enrollment.rating = rating;
    
    userEnrollments!.set(courseId, enrollment);
    return enrollment;
  }

  async updateCourseProgress(userId: string, courseId: number, progress: number): Promise<CourseEnrollment> {
    const userEnrollments = this.courseEnrollmentsMap.get(userId);
    const enrollment = userEnrollments?.get(courseId);
    if (!enrollment) throw new Error('Enrollment not found');
    
    enrollment.progress = progress;
    userEnrollments!.set(courseId, enrollment);
    return enrollment;
  }

  async isEnrolledInCourse(userId: string, courseId: number): Promise<boolean> {
    const userEnrollments = this.courseEnrollmentsMap.get(userId);
    return userEnrollments ? userEnrollments.has(courseId) : false;
  }

  async getEventRegistrations(userId: string): Promise<EventRegistration[]> {
    const registrations = this.eventRegistrationsMap.get(userId);
    return registrations ? Array.from(registrations.values()) : [];
  }

  async registerForEvent(userId: string, eventId: number): Promise<EventRegistration> {
    const registration: EventRegistration = {
      id: Date.now(),
      userId,
      eventId,
      registeredAt: new Date(),
      attendedAt: null,
      rating: null,
    };
    
    const userRegistrations = this.eventRegistrationsMap.get(userId) || new Map();
    userRegistrations.set(eventId, registration);
    this.eventRegistrationsMap.set(userId, userRegistrations);
    return registration;
  }

  async attendEvent(userId: string, eventId: number, rating?: number): Promise<EventRegistration> {
    const userRegistrations = this.eventRegistrationsMap.get(userId);
    const registration = userRegistrations?.get(eventId);
    if (!registration) throw new Error('Registration not found');
    
    registration.attendedAt = new Date();
    if (rating) registration.rating = rating;
    
    userRegistrations!.set(eventId, registration);
    return registration;
  }

  async isRegisteredForEvent(userId: string, eventId: number): Promise<boolean> {
    const userRegistrations = this.eventRegistrationsMap.get(userId);
    return userRegistrations ? userRegistrations.has(eventId) : false;
  }

  async startDashboardSession(userId: string, page: string): Promise<DashboardSession> {
    const session: DashboardSession = {
      id: this.nextSessionId++,
      userId,
      page,
      sessionStart: new Date(),
      sessionEnd: null,
      timeSpentMinutes: 0,
      createdAt: new Date(),
    };
    this.dashboardSessionsMap.set(session.id, session);
    return session;
  }

  async endDashboardSession(userId: string, sessionId: number): Promise<void> {
    const session = this.dashboardSessionsMap.get(sessionId);
    if (session && session.userId === userId) {
      session.sessionEnd = new Date();
      const duration = (session.sessionEnd.getTime() - session.sessionStart!.getTime()) / 60000;
      session.timeSpentMinutes = Math.round(duration);
      this.dashboardSessionsMap.set(sessionId, session);
    }
  }

  async updateSessionTime(
    userId: string,
    sessionId: number,
    timeSpentMinutes: number,
  ): Promise<void> {
    const session = this.dashboardSessionsMap.get(sessionId);
    if (session && session.userId === userId) {
      session.timeSpentMinutes = timeSpentMinutes;
      this.dashboardSessionsMap.set(sessionId, session);
    }
  }

  async getPendingContent(type?: string): Promise<any[]> {
    const pending: any[] = [];
    
    if (!type || type === 'job') {
      pending.push(...Array.from(this.jobs.values()).filter(j => j.status === 'pending'));
    }
    if (!type || type === 'course') {
      pending.push(...Array.from(this.courses.values()).filter(c => c.status === 'pending'));
    }
    if (!type || type === 'content') {
      pending.push(...Array.from(this.contentItems.values()).filter(c => c.status === 'pending'));
    }
    if (!type || type === 'event') {
      pending.push(...Array.from(this.events.values()).filter(e => e.status === 'pending'));
    }
    
    return pending;
  }

  async approveContent(contentType: string, contentId: number, moderatorId: string): Promise<any> {
    let content: any;
    
    switch (contentType) {
      case 'job':
        content = this.jobs.get(contentId);
        if (content) {
          content.status = 'approved';
          this.jobs.set(contentId, content);
        }
        break;
      case 'course':
        content = this.courses.get(contentId);
        if (content) {
          content.status = 'approved';
          this.courses.set(contentId, content);
        }
        break;
      case 'content':
        content = this.contentItems.get(contentId);
        if (content) {
          content.status = 'approved';
          this.contentItems.set(contentId, content);
        }
        break;
      case 'event':
        content = this.events.get(contentId);
        if (content) {
          content.status = 'approved';
          this.events.set(contentId, content);
        }
        break;
    }
    
    const moderationAction: ModerationAction = {
      id: this.nextModerationId++,
      contentType,
      contentId,
      contentTitle: content?.title || 'Unknown',
      previousStatus: 'pending',
      newStatus: 'approved',
      moderatorId,
      rejectionReason: null,
      createdAt: new Date(),
    };
    this.moderationActionsArr.push(moderationAction);
    
    return content;
  }

  async rejectContent(contentType: string, contentId: number, moderatorId: string, rejectionReason: string): Promise<any> {
    let content: any;
    
    switch (contentType) {
      case 'job':
        content = this.jobs.get(contentId);
        if (content) {
          content.status = 'rejected';
          this.jobs.set(contentId, content);
        }
        break;
      case 'course':
        content = this.courses.get(contentId);
        if (content) {
          content.status = 'rejected';
          this.courses.set(contentId, content);
        }
        break;
      case 'content':
        content = this.contentItems.get(contentId);
        if (content) {
          content.status = 'rejected';
          this.contentItems.set(contentId, content);
        }
        break;
      case 'event':
        content = this.events.get(contentId);
        if (content) {
          content.status = 'rejected';
          this.events.set(contentId, content);
        }
        break;
    }
    
    const moderationAction: ModerationAction = {
      id: this.nextModerationId++,
      contentType,
      contentId,
      contentTitle: content?.title || 'Unknown',
      previousStatus: 'pending',
      newStatus: 'rejected',
      moderatorId,
      rejectionReason,
      createdAt: new Date(),
    };
    this.moderationActionsArr.push(moderationAction);
    
    return content;
  }

  async getModerationHistory(filters: any, limit: number, offset: number): Promise<ModerationAction[]> {
    let actions = [...this.moderationActionsArr];
    
    if (filters.contentType) {
      actions = actions.filter(a => a.contentType === filters.contentType);
    }
    if (filters.moderatorId) {
      actions = actions.filter(a => a.moderatorId === filters.moderatorId);
    }
    
    return actions.slice(offset, offset + limit);
  }

  async getModerationStats(): Promise<any> {
    const approved = this.moderationActionsArr.filter(a => a.newStatus === 'approved').length;
    const rejected = this.moderationActionsArr.filter(a => a.newStatus === 'rejected').length;
    const pending = await this.getPendingContent();
    
    return {
      pendingCount: pending.length,
      approvedCount: approved,
      rejectedCount: rejected,
    };
  }

  async getCreatorContent(creatorId: string, type?: string, status?: string): Promise<any[]> {
    const content: any[] = [];
    
    if (!type || type === 'job') {
      let jobs = Array.from(this.jobs.values()).filter(j => j.posterId === creatorId);
      if (status) jobs = jobs.filter(j => j.status === status);
      content.push(...jobs);
    }
    if (!type || type === 'course') {
      let courses = Array.from(this.courses.values()).filter(c => c.instructorId === creatorId);
      if (status) courses = courses.filter(c => c.status === status);
      content.push(...courses);
    }
    if (!type || type === 'content') {
      let items = Array.from(this.contentItems.values()).filter(c => c.authorId === creatorId);
      if (status) items = items.filter(c => c.status === status);
      content.push(...items);
    }
    if (!type || type === 'event') {
      let events = Array.from(this.events.values()).filter(e => e.organizerId === creatorId);
      if (status) events = events.filter(e => e.status === status);
      content.push(...events);
    }
    
    return content;
  }

  async getAnnouncements(filters?: { status?: string; targetAudience?: string; type?: string }): Promise<Announcement[]> {
    let announcements = Array.from(this.announcementsMap.values());
    
    if (filters?.status) {
      announcements = announcements.filter(a => a.status === filters.status);
    }
    if (filters?.targetAudience) {
      announcements = announcements.filter(a => a.targetAudience === filters.targetAudience || a.targetAudience === 'all');
    }
    if (filters?.type) {
      announcements = announcements.filter(a => a.type === filters.type);
    }
    
    return announcements.sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async getAnnouncementById(id: number): Promise<Announcement | undefined> {
    return this.announcementsMap.get(id);
  }

  async createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement> {
    const newAnnouncement: Announcement = {
      ...announcement,
      id: this.nextAnnouncementId++,
      createdAt: new Date(),
      updatedAt: new Date(),
      viewCount: 0,
      clickCount: 0,
      dismissCount: 0,
    } as Announcement;
    this.announcementsMap.set(newAnnouncement.id, newAnnouncement);
    return newAnnouncement;
  }

  async updateAnnouncement(id: number, announcement: Partial<InsertAnnouncement>): Promise<Announcement> {
    const existing = this.announcementsMap.get(id);
    if (!existing) throw new Error('Announcement not found');
    const updated = { ...existing, ...announcement, updatedAt: new Date() };
    this.announcementsMap.set(id, updated);
    return updated;
  }

  async deleteAnnouncement(id: number): Promise<void> {
    this.announcementsMap.delete(id);
  }

  async archiveAnnouncement(id: number): Promise<Announcement> {
    const announcement = this.announcementsMap.get(id);
    if (!announcement) throw new Error('Announcement not found');
    announcement.status = 'archived';
    announcement.updatedAt = new Date();
    this.announcementsMap.set(id, announcement);
    return announcement;
  }

  async getAnnouncementsForUser(userId: string): Promise<Announcement[]> {
    const user = this.users.get(userId);
    if (!user) return [];
    
    const userInteractions = this.announcementInteractionsMap.get(userId);
    const dismissedIds = new Set(
      userInteractions 
        ? Array.from(userInteractions.entries())
            .filter(([_, i]) => i.isDismissed)
            .map(([id]) => id)
        : []
    );
    
    return Array.from(this.announcementsMap.values())
      .filter(a => 
        a.status === 'active' &&
        (a.targetAudience === 'all' || a.targetAudience === user.role) &&
        !dismissedIds.has(a.id)
      )
      .sort((a, b) => {
        if (a.priority !== b.priority) return (a.priority === 'critical' ? -1 : b.priority === 'critical' ? 1 : 0);
        return b.createdAt!.getTime() - a.createdAt!.getTime();
      });
  }

  async getUserAnnouncementInteraction(userId: string, announcementId: number): Promise<AnnouncementInteraction | undefined> {
    const userInteractions = this.announcementInteractionsMap.get(userId);
    return userInteractions?.get(announcementId);
  }

  async markAnnouncementAsViewed(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const userInteractions = this.announcementInteractionsMap.get(userId) || new Map();
    const interaction = userInteractions.get(announcementId) || {
      id: Date.now(),
      userId,
      announcementId,
      isViewed: false,
      isClicked: false,
      isDismissed: false,
      viewedAt: null,
      clickedAt: null,
      dismissedAt: null,
    };
    
    if (!interaction.isViewed) {
      interaction.isViewed = true;
      interaction.viewedAt = new Date();
      await this.incrementAnnouncementViews(announcementId);
    }
    
    userInteractions.set(announcementId, interaction);
    this.announcementInteractionsMap.set(userId, userInteractions);
    return interaction;
  }

  async markAnnouncementAsClicked(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const userInteractions = this.announcementInteractionsMap.get(userId) || new Map();
    const interaction = userInteractions.get(announcementId) || {
      id: Date.now(),
      userId,
      announcementId,
      isViewed: true,
      isClicked: false,
      isDismissed: false,
      viewedAt: new Date(),
      clickedAt: null,
      dismissedAt: null,
    };
    
    if (!interaction.isClicked) {
      interaction.isClicked = true;
      interaction.clickedAt = new Date();
      await this.incrementAnnouncementClicks(announcementId);
    }
    
    userInteractions.set(announcementId, interaction);
    this.announcementInteractionsMap.set(userId, userInteractions);
    return interaction;
  }

  async dismissAnnouncement(userId: string, announcementId: number): Promise<AnnouncementInteraction> {
    const userInteractions = this.announcementInteractionsMap.get(userId) || new Map();
    const interaction = userInteractions.get(announcementId) || {
      id: Date.now(),
      userId,
      announcementId,
      isViewed: true,
      isClicked: false,
      isDismissed: false,
      viewedAt: new Date(),
      clickedAt: null,
      dismissedAt: null,
    };
    
    if (!interaction.isDismissed) {
      interaction.isDismissed = true;
      interaction.dismissedAt = new Date();
      await this.incrementAnnouncementDismissals(announcementId);
    }
    
    userInteractions.set(announcementId, interaction);
    this.announcementInteractionsMap.set(userId, userInteractions);
    return interaction;
  }

  async getDismissedAnnouncements(userId: string): Promise<Announcement[]> {
    const userInteractions = this.announcementInteractionsMap.get(userId);
    if (!userInteractions) return [];
    
    const dismissedIds = Array.from(userInteractions.entries())
      .filter(([_, i]) => i.isDismissed)
      .map(([id]) => id);
    
    return dismissedIds
      .map(id => this.announcementsMap.get(id))
      .filter((a): a is Announcement => a !== undefined);
  }

  async incrementAnnouncementViews(announcementId: number): Promise<void> {
    const announcement = this.announcementsMap.get(announcementId);
    if (announcement) {
      announcement.viewCount = (announcement.viewCount || 0) + 1;
      this.announcementsMap.set(announcementId, announcement);
    }
  }

  async incrementAnnouncementClicks(announcementId: number): Promise<void> {
    const announcement = this.announcementsMap.get(announcementId);
    if (announcement) {
      announcement.clickCount = (announcement.clickCount || 0) + 1;
      this.announcementsMap.set(announcementId, announcement);
    }
  }

  async incrementAnnouncementDismissals(announcementId: number): Promise<void> {
    const announcement = this.announcementsMap.get(announcementId);
    if (announcement) {
      announcement.dismissCount = (announcement.dismissCount || 0) + 1;
      this.announcementsMap.set(announcementId, announcement);
    }
  }

  async getAnnouncementAnalytics(announcementId: number): Promise<any> {
    const announcement = this.announcementsMap.get(announcementId);
    if (!announcement) return null;
    
    let totalViews = 0, totalClicks = 0, totalDismissals = 0;
    const uniqueUsers = new Set<string>();
    
    for (const [userId, interactions] of Array.from(this.announcementInteractionsMap)) {
      const interaction = interactions.get(announcementId);
      if (interaction) {
        uniqueUsers.add(userId);
        if (interaction.isViewed) totalViews++;
        if (interaction.isClicked) totalClicks++;
        if (interaction.isDismissed) totalDismissals++;
      }
    }
    
    return {
      announcement,
      analytics: {
        viewCount: announcement.viewCount || 0,
        clickCount: announcement.clickCount || 0,
        dismissCount: announcement.dismissCount || 0,
        totalViews,
        totalClicks,
        totalDismissals,
        uniqueUsers: uniqueUsers.size,
        clickThroughRate: totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(2) : '0.00',
        dismissalRate: totalViews > 0 ? ((totalDismissals / totalViews) * 100).toFixed(2) : '0.00',
      }
    };
  }

  async getLiveRegistrationStats(): Promise<any> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const allUsers = Array.from(this.users.values());
    const todayRegistrations = allUsers.filter(u => u.createdAt && u.createdAt >= today);
    
    const userRegistrations = todayRegistrations.filter(u => u.role === 'user').length;
    const creatorRegistrations = todayRegistrations.filter(u => u.role === 'creator').length;
    
    const totalUsers = allUsers.filter(u => u.role === 'user').length;
    const totalCreators = allUsers.filter(u => u.role === 'creator').length;
    
    return {
      todayUserRegistrations: userRegistrations,
      todayCreatorRegistrations: creatorRegistrations,
      totalUsers,
      totalCreators,
      totalRegistrations: todayRegistrations.length
    };
  }

  async updateRegistrationStats(userRegistrations: number, creatorRegistrations: number): Promise<void> {
    // No-op for in-memory storage
  }

  async getRecentRegistrations(hours: number = 24): Promise<any[]> {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    return Array.from(this.users.values())
      .filter(u => u.createdAt && u.createdAt >= cutoffTime)
      .map(u => ({
        id: u.id,
        email: u.email,
        username: u.username,
        role: u.role,
        createdAt: u.createdAt
      }))
      .sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }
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

  async getProfessionalProfile(userId: string): Promise<ProfessionalProfile | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [profile] = await db
      .select()
      .from(professionalProfiles)
      .where(eq(professionalProfiles.userId, userId));
    return profile;
  }

  async updateProfessionalProfile(
    userId: string,
    profileData: ProfessionalProfileUpdate,
  ): Promise<ProfessionalProfile> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const data = {
      ...profileData,
      ...(profileData.skills
        ? { skillSearch: profileData.skills.map((skill) => skill.name.toLowerCase()) }
        : {}),
    };
    const [profile] = await db
      .insert(professionalProfiles)
      .values({ userId, ...data })
      .onConflictDoUpdate({
        target: professionalProfiles.userId,
        set: { ...data, updatedAt: sql`NOW()` },
      })
      .returning();
    return profile;
  }

  async getPublicProfessionalProfile(userId: string): Promise<ProfessionalProfileWithOwner | undefined> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const [row] = await db
      .select({
        profile: professionalProfiles,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(professionalProfiles)
      .innerJoin(users, eq(professionalProfiles.userId, users.id))
      .where(and(
        eq(professionalProfiles.userId, userId),
        eq(professionalProfiles.isDiscoverable, true),
      ));
    return row ? { ...row.profile, firstName: row.firstName, lastName: row.lastName } : undefined;
  }

  async searchPublicProfessionalProfiles(
    filters: ProfessionalProfileSearchFilters,
  ): Promise<ProfessionalProfileWithOwner[]> {
    if (!db) {
      throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
    }
    const conditions = [eq(professionalProfiles.isDiscoverable, true)];
    if (filters.specialization) {
      conditions.push(ilike(professionalProfiles.specialization, `%${filters.specialization}%`));
    }
    if (filters.experienceLevel) {
      conditions.push(eq(professionalProfiles.experienceLevel, filters.experienceLevel));
    }
    if (filters.location) {
      conditions.push(ilike(professionalProfiles.location, `%${filters.location}%`));
    }
    if (filters.skill) {
      conditions.push(eq(professionalProfiles.showSkills, true));
      conditions.push(sql`${professionalProfiles.skillSearch} @> ARRAY[${filters.skill.toLowerCase()}]::text[]`);
    }
    if (filters.query) {
      const term = `%${filters.query}%`;
      const queryConditions = [
        ilike(users.firstName, term),
        ilike(users.lastName, term),
        ilike(professionalProfiles.headline, term),
        ilike(professionalProfiles.bio, term),
        ilike(professionalProfiles.location, term),
        ilike(professionalProfiles.specialization, term),
        sql`(${professionalProfiles.showSkills} AND ${professionalProfiles.skills}::text ILIKE ${term})`,
      ];
      conditions.push(or(...queryConditions)!);
    }
    const rows = await db
      .select({
        profile: professionalProfiles,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(professionalProfiles)
      .innerJoin(users, eq(professionalProfiles.userId, users.id))
      .where(and(...conditions))
      .limit(Math.max(1, Math.min(filters.limit, 50)));
    return rows.map((row: {
      profile: ProfessionalProfile;
      firstName: string | null;
      lastName: string | null;
    }) => ({
      ...row.profile,
      firstName: row.firstName,
      lastName: row.lastName,
    }));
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

  async searchJobs(query: string, showAll = false): Promise<Job[]> {
    const conditions = [
      eq(jobs.isActive, true),
      ilike(jobs.title, `%${query}%`),
    ];
    if (!showAll) {
      conditions.push(eq(jobs.status, "approved"));
    }
    return await db
      .select()
      .from(jobs)
      .where(and(...conditions))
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
  async getNews(filters?: { category?: string; showAll?: boolean }): Promise<News[]> {
    const conditions = [];

    if (!filters?.showAll) {
      conditions.push(eq(news.isPublished, true));
    }
    if (filters?.category) {
      conditions.push(eq(news.category, filters.category));
    }

    return await db
      .select()
      .from(news)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(news.createdAt));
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

  async incrementNewsLikes(id: number): Promise<void> {
    await db
      .update(news)
      .set({ likes: sql`${news.likes} + 1` })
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

  async updateSessionTime(
    userId: string,
    sessionId: number,
    timeSpentMinutes: number,
  ): Promise<void> {
    const [updatedSession] = await db
      .update(dashboardSessions)
      .set({
        timeSpentMinutes,
        sessionEnd: new Date()
      })
      .where(
        and(
          eq(dashboardSessions.id, sessionId),
          eq(dashboardSessions.userId, userId),
        ),
      )
      .returning({ userId: dashboardSessions.userId });

    if (updatedSession) {
      const currentStats = await this.getProfileStats(updatedSession.userId);
      const newTotalTime = (currentStats?.totalTimeSpent || 0) + timeSpentMinutes;
      
      if (!currentStats) {
        await this.createProfileStats({ 
          userId: updatedSession.userId,
          totalTimeSpent: newTotalTime 
        } as InsertProfileStats);
      } else {
        await this.updateProfileStats(updatedSession.userId, { totalTimeSpent: newTotalTime });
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
      allPending.push(...pendingJobs.map((item: Job) => ({ ...item, contentType: 'job' })));
    }
    
    if (!type || type === 'course') {
      const pendingCourses = await db
        .select()
        .from(courses)
        .where(eq(courses.status, 'pending'))
        .orderBy(desc(courses.createdAt));
      allPending.push(...pendingCourses.map((item: Course) => ({ ...item, contentType: 'course' })));
    }
    
    if (!type || type === 'content') {
      const pendingContent = await db
        .select()
        .from(content)
        .where(eq(content.status, 'pending'))
        .orderBy(desc(content.createdAt));
      allPending.push(...pendingContent.map((item: Content) => ({ ...item, contentType: 'content' })));
    }
    
    if (!type || type === 'event') {
      const pendingEvents = await db
        .select()
        .from(events)
        .where(eq(events.status, 'pending'))
        .orderBy(desc(events.createdAt));
      allPending.push(...pendingEvents.map((item: Event) => ({ ...item, contentType: 'event' })));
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
      allContent.push(...creatorJobs.map((item: Job) => ({ ...item, contentType: 'job' })));
    }
    
    if (!type || type === 'course') {
      const conditions = [eq(courses.instructorId, creatorId)];
      if (status) conditions.push(eq(courses.status, status));
      
      const creatorCourses = await db
        .select()
        .from(courses)
        .where(and(...conditions))
        .orderBy(desc(courses.createdAt));
      allContent.push(...creatorCourses.map((item: Course) => ({ ...item, contentType: 'course' })));
    }
    
    if (!type || type === 'content') {
      const conditions = [eq(content.authorId, creatorId)];
      if (status) conditions.push(eq(content.status, status));
      
      const creatorContent = await db
        .select()
        .from(content)
        .where(and(...conditions))
        .orderBy(desc(content.createdAt));
      allContent.push(...creatorContent.map((item: Content) => ({ ...item, contentType: 'content' })));
    }
    
    if (!type || type === 'event') {
      const conditions = [eq(events.organizerId, creatorId)];
      if (status) conditions.push(eq(events.status, status));
      
      const creatorEvents = await db
        .select()
        .from(events)
        .where(and(...conditions))
        .orderBy(desc(events.createdAt));
      allContent.push(...creatorEvents.map((item: Event) => ({ ...item, contentType: 'event' })));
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
    // Delete all interactions first due to foreign key constraints
    await db.delete(announcementInteractions).where(eq(announcementInteractions.announcementId, id));
    // Then delete the announcement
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

    conditions.push(or(...audienceConditions)!);

    // Filter out announcements that the user has already dismissed
    const dismissedInteractions = await db
      .select({ announcementId: announcementInteractions.announcementId })
      .from(announcementInteractions)
      .where(and(
        eq(announcementInteractions.userId, userId),
        eq(announcementInteractions.isDismissed, true)
      ));

    if (dismissedInteractions.length > 0) {
      const dismissedIds = dismissedInteractions.map((i: Pick<AnnouncementInteraction, "announcementId">) => i.announcementId);
      conditions.push(notInArray(announcements.id, dismissedIds));
    }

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
    
    const userRegistrations = todayRegistrations.filter((u: User) => u.role === 'user').length;
    const creatorRegistrations = todayRegistrations.filter((u: User) => u.role === 'creator').length;
    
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

if (!db && process.env.NODE_ENV === "production") {
  throw new Error("Database-backed storage is required in production");
}

export const storage = db ? new DatabaseStorage() : new MemStorage();