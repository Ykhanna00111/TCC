import {
  users,
  jobs,
  courses,
  content,
  events,
  news,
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
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, ilike, sql } from "drizzle-orm";

export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;

  // Job operations
  getJobs(filters?: { location?: string; type?: string; level?: string }): Promise<Job[]>;
  getJobById(id: number): Promise<Job | undefined>;
  createJob(job: InsertJob): Promise<Job>;
  updateJob(id: number, job: Partial<InsertJob>): Promise<Job>;
  deleteJob(id: number): Promise<void>;
  searchJobs(query: string): Promise<Job[]>;

  // Course operations
  getCourses(filters?: { category?: string; level?: string; isFree?: boolean }): Promise<Course[]>;
  getCourseById(id: number): Promise<Course | undefined>;
  createCourse(course: InsertCourse): Promise<Course>;
  updateCourse(id: number, course: Partial<InsertCourse>): Promise<Course>;
  deleteCourse(id: number): Promise<void>;

  // Content operations
  getContent(filters?: { type?: string; category?: string }): Promise<Content[]>;
  getContentById(id: number): Promise<Content | undefined>;
  createContent(content: InsertContent): Promise<Content>;
  updateContent(id: number, content: Partial<InsertContent>): Promise<Content>;
  deleteContent(id: number): Promise<void>;
  incrementContentViews(id: number): Promise<void>;
  incrementContentLikes(id: number): Promise<void>;

  // Event operations
  getEvents(filters?: { type?: string }): Promise<Event[]>;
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
}

// In-memory storage implementation to avoid database connection issues
export class MemStorage implements IStorage {
  private users: Map<string, User> = new Map();
  private jobs: Job[] = [];
  private courses: Course[] = [];
  private content: Content[] = [];
  private events: Event[] = [];
  private news: News[] = [];
  private idCounter = 1;

  constructor() {
    this.initSampleData();
  }

  private initSampleData() {
    // Add sample user
    const sampleUser: User = {
      id: "demo_user",
      email: "demo@cyberinfosec.com",
      firstName: "Demo",
      lastName: "User",
      profileImageUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?ixlib=rb-1.2.1&auto=format&fit=facearea&facepad=2&w=256&h=256&q=80",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(sampleUser.id, sampleUser);

    // Add sample jobs
    this.jobs = [
      {
        id: this.idCounter++,
        title: "Senior Cybersecurity Analyst",
        company: "CyberDefense Corp",
        location: "San Francisco, CA",
        salary: "$120,000 - $150,000",
        type: "full-time",
        level: "senior",
        description: "Lead cybersecurity initiatives and threat analysis for enterprise clients.",
        requirements: "5+ years experience, CISSP certification preferred",
        companyLogo: "https://images.unsplash.com/photo-1560472354-b33ff0c44a43?w=64&h=64&fit=crop&crop=center",
        isActive: true,
        creatorId: "demo_user",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: this.idCounter++,
        title: "Penetration Tester",
        company: "SecureNet Solutions",
        location: "Remote",
        salary: "$90,000 - $120,000",
        type: "remote",
        level: "mid",
        description: "Conduct penetration testing and vulnerability assessments.",
        requirements: "CEH or OSCP certification, 3+ years experience",
        companyLogo: "https://images.unsplash.com/photo-1560472355-536de3962603?w=64&h=64&fit=crop&crop=center",
        isActive: true,
        creatorId: "demo_user",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // Add sample courses
    this.courses = [
      {
        id: this.idCounter++,
        title: "Ethical Hacking Fundamentals",
        description: "Learn the basics of ethical hacking and penetration testing",
        instructorId: "demo_user",
        price: "0",
        isFree: true,
        duration: 20,
        level: "beginner",
        category: "penetration-testing",
        imageUrl: "https://images.unsplash.com/photo-1563206767-5b18f218e8de?w=400&h=300&fit=crop",
        rating: "4.8",
        enrollmentCount: 1250,
        isPublished: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: this.idCounter++,
        title: "Advanced Malware Analysis",
        description: "Deep dive into malware analysis techniques and tools",
        instructorId: "demo_user",
        price: "199.99",
        isFree: false,
        duration: 40,
        level: "advanced",
        category: "malware-analysis",
        imageUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=300&fit=crop",
        rating: "4.9",
        enrollmentCount: 450,
        isPublished: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // Add sample content
    this.content = [
      {
        id: this.idCounter++,
        title: "Top 10 OWASP Vulnerabilities 2024",
        description: "Complete guide to the latest OWASP Top 10 security vulnerabilities",
        authorId: "demo_user",
        type: "writeup",
        category: "web-security",
        content: "Detailed analysis of the OWASP Top 10 vulnerabilities...",
        imageUrl: "https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=400&h=300&fit=crop",
        videoUrl: null,
        views: 2850,
        likes: 156,
        isPublished: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // Add sample events
    this.events = [
      {
        id: this.idCounter++,
        title: "Global CTF Championship 2024",
        description: "Join the world's largest capture-the-flag competition",
        type: "ctf",
        location: "Virtual",
        startDate: new Date('2024-12-15T10:00:00Z'),
        endDate: new Date('2024-12-17T18:00:00Z'),
        prizePool: "$50,000",
        registrationUrl: "https://ctf.example.com/register",
        imageUrl: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&h=300&fit=crop",
        participantCount: 2500,
        isActive: true,
        creatorId: "demo_user",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // Add sample news
    this.news = [
      {
        id: this.idCounter++,
        title: "Major Data Breach Affects 50 Million Users",
        description: "Breaking: Major tech company confirms massive security incident",
        content: "A major technology company has confirmed a significant data breach...",
        category: "breaking",
        imageUrl: "https://images.unsplash.com/photo-1563986768609-322da13575f3?w=400&h=300&fit=crop",
        author: "CyberNews Team",
        sourceUrl: "https://example.com/news",
        isBreaking: true,
        views: 15420,
        isPublished: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
  }

  // User operations (mandatory for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const user: User = {
      ...userData,
      createdAt: this.users.get(userData.id)?.createdAt || new Date(),
      updatedAt: new Date(),
    };
    this.users.set(userData.id, user);
    return user;
  }

  // Job operations
  async getJobs(filters?: { location?: string; type?: string; level?: string }): Promise<Job[]> {
    let filteredJobs = this.jobs.filter(job => job.isActive);

    if (filters?.location && filters.location !== "All Locations" && filters.location !== "all") {
      filteredJobs = filteredJobs.filter(job => 
        job.location.toLowerCase().includes(filters.location!.toLowerCase())
      );
    }
    if (filters?.type) {
      filteredJobs = filteredJobs.filter(job => job.type === filters.type);
    }
    if (filters?.level) {
      filteredJobs = filteredJobs.filter(job => job.level === filters.level);
    }

    return filteredJobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getJobById(id: number): Promise<Job | undefined> {
    return this.jobs.find(job => job.id === id);
  }

  async createJob(job: InsertJob): Promise<Job> {
    const newJob: Job = {
      ...job,
      id: this.idCounter++,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.jobs.push(newJob);
    return newJob;
  }

  async updateJob(id: number, jobUpdate: Partial<InsertJob>): Promise<Job> {
    const jobIndex = this.jobs.findIndex(job => job.id === id);
    if (jobIndex === -1) {
      throw new Error('Job not found');
    }
    
    this.jobs[jobIndex] = {
      ...this.jobs[jobIndex],
      ...jobUpdate,
      updatedAt: new Date(),
    };
    return this.jobs[jobIndex];
  }

  async deleteJob(id: number): Promise<void> {
    const jobIndex = this.jobs.findIndex(job => job.id === id);
    if (jobIndex !== -1) {
      this.jobs[jobIndex].isActive = false;
    }
  }

  async searchJobs(query: string): Promise<Job[]> {
    return this.jobs.filter(job => 
      job.isActive && 
      job.title.toLowerCase().includes(query.toLowerCase())
    ).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  // Course operations
  async getCourses(filters?: { category?: string; level?: string; isFree?: boolean }): Promise<Course[]> {
    let filteredCourses = this.courses.filter(course => course.isPublished);

    if (filters?.category) {
      filteredCourses = filteredCourses.filter(course => course.category === filters.category);
    }
    if (filters?.level) {
      filteredCourses = filteredCourses.filter(course => course.level === filters.level);
    }
    if (filters?.isFree !== undefined) {
      filteredCourses = filteredCourses.filter(course => course.isFree === filters.isFree);
    }

    return filteredCourses.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getCourseById(id: number): Promise<Course | undefined> {
    return this.courses.find(course => course.id === id);
  }

  async createCourse(course: InsertCourse): Promise<Course> {
    const newCourse: Course = {
      ...course,
      id: this.idCounter++,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.courses.push(newCourse);
    return newCourse;
  }

  async updateCourse(id: number, courseUpdate: Partial<InsertCourse>): Promise<Course> {
    const courseIndex = this.courses.findIndex(course => course.id === id);
    if (courseIndex === -1) {
      throw new Error('Course not found');
    }
    
    this.courses[courseIndex] = {
      ...this.courses[courseIndex],
      ...courseUpdate,
      updatedAt: new Date(),
    };
    return this.courses[courseIndex];
  }

  async deleteCourse(id: number): Promise<void> {
    const courseIndex = this.courses.findIndex(course => course.id === id);
    if (courseIndex !== -1) {
      this.courses[courseIndex].isPublished = false;
    }
  }

  // Content operations
  async getContent(filters?: { type?: string; category?: string }): Promise<Content[]> {
    let filteredContent = this.content.filter(content => content.isPublished);

    if (filters?.type) {
      filteredContent = filteredContent.filter(content => content.type === filters.type);
    }
    if (filters?.category) {
      filteredContent = filteredContent.filter(content => content.category === filters.category);
    }

    return filteredContent.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getContentById(id: number): Promise<Content | undefined> {
    return this.content.find(content => content.id === id);
  }

  async createContent(contentData: InsertContent): Promise<Content> {
    const newContent: Content = {
      ...contentData,
      id: this.idCounter++,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.content.push(newContent);
    return newContent;
  }

  async updateContent(id: number, contentUpdate: Partial<InsertContent>): Promise<Content> {
    const contentIndex = this.content.findIndex(content => content.id === id);
    if (contentIndex === -1) {
      throw new Error('Content not found');
    }
    
    this.content[contentIndex] = {
      ...this.content[contentIndex],
      ...contentUpdate,
      updatedAt: new Date(),
    };
    return this.content[contentIndex];
  }

  async deleteContent(id: number): Promise<void> {
    const contentIndex = this.content.findIndex(content => content.id === id);
    if (contentIndex !== -1) {
      this.content[contentIndex].isPublished = false;
    }
  }

  async incrementContentViews(id: number): Promise<void> {
    const contentIndex = this.content.findIndex(content => content.id === id);
    if (contentIndex !== -1) {
      this.content[contentIndex].views += 1;
    }
  }

  async incrementContentLikes(id: number): Promise<void> {
    const contentIndex = this.content.findIndex(content => content.id === id);
    if (contentIndex !== -1) {
      this.content[contentIndex].likes += 1;
    }
  }

  // Event operations
  async getEvents(filters?: { type?: string }): Promise<Event[]> {
    let filteredEvents = this.events.filter(event => event.isActive);

    if (filters?.type) {
      filteredEvents = filteredEvents.filter(event => event.type === filters.type);
    }

    return filteredEvents.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  }

  async getEventById(id: number): Promise<Event | undefined> {
    return this.events.find(event => event.id === id);
  }

  async createEvent(event: InsertEvent): Promise<Event> {
    const newEvent: Event = {
      ...event,
      id: this.idCounter++,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.events.push(newEvent);
    return newEvent;
  }

  async updateEvent(id: number, eventUpdate: Partial<InsertEvent>): Promise<Event> {
    const eventIndex = this.events.findIndex(event => event.id === id);
    if (eventIndex === -1) {
      throw new Error('Event not found');
    }
    
    this.events[eventIndex] = {
      ...this.events[eventIndex],
      ...eventUpdate,
      updatedAt: new Date(),
    };
    return this.events[eventIndex];
  }

  async deleteEvent(id: number): Promise<void> {
    const eventIndex = this.events.findIndex(event => event.id === id);
    if (eventIndex !== -1) {
      this.events[eventIndex].isActive = false;
    }
  }

  // News operations
  async getNews(filters?: { category?: string }): Promise<News[]> {
    let filteredNews = this.news.filter(news => news.isPublished);

    if (filters?.category) {
      filteredNews = filteredNews.filter(news => news.category === filters.category);
    }

    return filteredNews.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getNewsById(id: number): Promise<News | undefined> {
    return this.news.find(news => news.id === id);
  }

  async createNews(newsData: InsertNews): Promise<News> {
    const newNews: News = {
      ...newsData,
      id: this.idCounter++,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.news.push(newNews);
    return newNews;
  }

  async updateNews(id: number, newsUpdate: Partial<InsertNews>): Promise<News> {
    const newsIndex = this.news.findIndex(news => news.id === id);
    if (newsIndex === -1) {
      throw new Error('News not found');
    }
    
    this.news[newsIndex] = {
      ...this.news[newsIndex],
      ...newsUpdate,
      updatedAt: new Date(),
    };
    return this.news[newsIndex];
  }

  async deleteNews(id: number): Promise<void> {
    const newsIndex = this.news.findIndex(news => news.id === id);
    if (newsIndex !== -1) {
      this.news[newsIndex].isPublished = false;
    }
  }

  async incrementNewsViews(id: number): Promise<void> {
    const newsIndex = this.news.findIndex(news => news.id === id);
    if (newsIndex !== -1) {
      this.news[newsIndex].views += 1;
    }
  }
}

export class DatabaseStorage implements IStorage {
  // User operations (mandatory for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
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

  // Job operations
  async getJobs(filters?: { location?: string; type?: string; level?: string }): Promise<Job[]> {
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
  async getCourses(filters?: { category?: string; level?: string; isFree?: boolean }): Promise<Course[]> {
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
  async getContent(filters?: { type?: string; category?: string }): Promise<Content[]> {
    const conditions = [eq(content.isPublished, true)];

    if (filters?.type) {
      conditions.push(eq(content.type, filters.type));
    }
    if (filters?.category) {
      conditions.push(eq(content.category, filters.category));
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
  async getEvents(filters?: { type?: string }): Promise<Event[]> {
    const conditions = [eq(events.isActive, true)];

    if (filters?.type) {
      conditions.push(eq(events.type, filters.type));
    }

    return await db.select().from(events).where(and(...conditions)).orderBy(events.startDate);
  }

  async getEventById(id: number): Promise<Event | undefined> {
    const [event] = await db.select().from(events).where(eq(events.id, id));
    return event;
  }

  async createEvent(event: InsertEvent): Promise<Event> {
    const [newEvent] = await db.insert(events).values(event).returning();
    return newEvent;
  }

  async updateEvent(id: number, event: Partial<InsertEvent>): Promise<Event> {
    const [updatedEvent] = await db
      .update(events)
      .set({ ...event, updatedAt: new Date() })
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
}

export const storage = new MemStorage();
