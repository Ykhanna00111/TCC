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
    // Initialize with sample data for demonstration
    this.jobs = [
      {
        id: 1,
        title: "Senior Cybersecurity Analyst",
        company: "CyberTech Solutions",
        location: "San Francisco, CA",
        salary: "$95,000 - $125,000",
        type: "full-time",
        workType: "hybrid",
        level: "senior",
        description: "Join our SOC team to monitor, analyze, and respond to security incidents. You'll work with cutting-edge security tools and technologies to protect our clients' digital assets.",
        requirements: "Bachelor's degree in Computer Science or related field, 5+ years of cybersecurity experience, CISSP or similar certification preferred, experience with SIEM tools, incident response, and threat hunting.",
        companyLogo: null,
        isActive: true,
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        id: 2,
        title: "Penetration Tester",
        company: "SecureNet Consulting",
        location: "Remote",
        salary: "$80,000 - $110,000",
        type: "full-time",
        workType: "remote",
        level: "mid",
        description: "Conduct penetration testing and vulnerability assessments for enterprise clients. Develop comprehensive security reports and work with clients to remediate findings.",
        requirements: "3+ years of penetration testing experience, CEH or OSCP certification, experience with web application testing, network security, and security tools like Metasploit, Burp Suite, and Nessus.",
        companyLogo: null,
        isActive: true,
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
      },
      {
        id: 3,
        title: "Junior Security Engineer",
        company: "TechStart Inc",
        location: "New York, NY",
        salary: "$65,000 - $85,000",
        type: "full-time",
        workType: "onsite",
        level: "entry",
        description: "Entry-level position for new graduates passionate about cybersecurity. You'll learn on the job while supporting our security team with monitoring, analysis, and basic incident response.",
        requirements: "Bachelor's degree in Cybersecurity, Computer Science, or related field, Security+ certification preferred, basic knowledge of networking and security concepts, eager to learn and grow.",
        companyLogo: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    this.courses = [
      {
        id: 1,
        title: "Introduction to Ethical Hacking",
        description: "Learn the fundamentals of ethical hacking and penetration testing. This comprehensive course covers reconnaissance, vulnerability assessment, and exploitation techniques.",
        instructorId: "instructor_1",
        price: "49.99",
        isFree: false,
        duration: 20,
        level: "beginner",
        category: "Penetration Testing",
        imageUrl: null,
        rating: "4.8",
        enrollmentCount: 1250,
        isPublished: true,
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
      },
      {
        id: 2,
        title: "Network Security Fundamentals",
        description: "Master the basics of network security, including firewalls, VPNs, intrusion detection systems, and network monitoring. Perfect for beginners in cybersecurity.",
        instructorId: "instructor_2",
        price: "0.00",
        isFree: true,
        duration: 15,
        level: "beginner",
        category: "Network Security",
        imageUrl: null,
        rating: "4.6",
        enrollmentCount: 2100,
        isPublished: true,
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      }
    ];

    this.content = [
      {
        id: 1,
        title: "Complete Guide to SQL Injection Prevention",
        description: "Learn how to identify, exploit, and prevent SQL injection vulnerabilities in web applications. Includes practical examples and best practices.",
        authorId: "author_1",
        type: "tutorial",
        category: "Web Security",
        content: "This comprehensive guide covers everything you need to know about SQL injection attacks and how to prevent them...",
        imageUrl: null,
        videoUrl: null,
        views: 1450,
        likes: 98,
        isPublished: true,
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
      },
      {
        id: 2,
        title: "Building a Home Lab for Cybersecurity Practice",
        description: "Step-by-step guide to setting up your own cybersecurity lab for learning and practice. Includes virtualization, network setup, and tool installation.",
        authorId: "author_2",
        type: "writeup",
        category: "Education",
        content: "Setting up a home lab is essential for any cybersecurity professional. Here's how to do it right...",
        imageUrl: null,
        videoUrl: null,
        views: 890,
        likes: 67,
        isPublished: true,
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
      }
    ];

    this.events = [
      {
        id: 1,
        title: "CyberDefense CTF 2024",
        description: "Join thousands of cybersecurity enthusiasts in this exciting capture-the-flag competition. Categories include web security, cryptography, forensics, and more.",
        type: "ctf",
        location: "Online",
        startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        endDate: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000),
        prizePool: "$25,000",
        registrationUrl: "https://ctf.example.com",
        imageUrl: null,
        participantCount: 1200,
        isActive: true,
        createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000)
      },
      {
        id: 2,
        title: "Global Cybersecurity Conference 2024",
        description: "Three-day conference featuring keynotes from industry leaders, hands-on workshops, and networking opportunities. Topics include AI in cybersecurity, cloud security, and incident response.",
        type: "conference",
        location: "Las Vegas, NV",
        startDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        endDate: new Date(Date.now() + 32 * 24 * 60 * 60 * 1000),
        prizePool: null,
        registrationUrl: "https://conference.example.com",
        imageUrl: null,
        participantCount: 850,
        isActive: true,
        createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000)
      }
    ];

    this.news = [
      {
        id: 1,
        title: "Major Security Vulnerability Discovered in Popular Enterprise Software",
        description: "A critical remote code execution vulnerability has been found in widely-used enterprise software, affecting millions of organizations worldwide.",
        content: "Security researchers have discovered a critical vulnerability that could allow attackers to execute arbitrary code remotely...",
        category: "breaking",
        imageUrl: null,
        author: "CyberNews Team",
        sourceUrl: "https://example.com/news/1",
        isBreaking: true,
        views: 5420,
        isPublished: true,
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000)
      },
      {
        id: 2,
        title: "New Cybersecurity Regulations Announced by Federal Government",
        description: "Government announces new cybersecurity requirements for critical infrastructure organizations, with compliance deadline set for next year.",
        content: "The federal government has announced comprehensive new cybersecurity regulations that will impact thousands of organizations...",
        category: "policy",
        imageUrl: null,
        author: "Policy Update Team",
        sourceUrl: "https://example.com/news/2",
        isBreaking: false,
        views: 2180,
        isPublished: true,
        createdAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - 6 * 60 * 60 * 1000)
      }
    ];
  }

  // Authentication methods
  async createAccount(email: string, password: string, firstName: string, lastName: string, role: 'user' | 'creator'): Promise<User> {
    // Simple password hashing (in production, use bcrypt)
    const hashedPassword = Buffer.from(password).toString('base64');
    const userId = `${role}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const user: User = {
      id: userId,
      email,
      firstName,
      lastName,
      profileImageUrl: null,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Store user with password (extend user object temporarily for storage)
    const userWithPassword = { ...user, password: hashedPassword };
    this.users.set(userId, userWithPassword as any);
    
    return user;
  }

  async authenticateUser(email: string, password: string): Promise<User | null> {
    // Simple password verification (in production, use bcrypt)
    const hashedPassword = Buffer.from(password).toString('base64');
    
    for (const [id, userData] of this.users.entries()) {
      const userWithPassword = userData as any;
      if (userWithPassword.email === email && userWithPassword.password === hashedPassword) {
        // Return user without password
        const { password: _, ...user } = userWithPassword;
        return user as User;
      }
    }
    
    return null;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    for (const [id, userData] of this.users.entries()) {
      if (userData.email === email) {
        const { password: _, ...user } = userData as any;
        return user as User;
      }
    }
    return undefined;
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

export const storage = new DatabaseStorage();
