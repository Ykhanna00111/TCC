import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import session from "express-session";
import { insertJobSchema, insertCourseSchema, insertContentSchema, insertEventSchema, insertNewsSchema, insertUserSchema, loginSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  // Simple session management for development
  app.use(session({
    secret: process.env.SESSION_SECRET || 'cybersec-dev-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false, // Set to true in production with HTTPS
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  }));

  // Authentication routes
  app.post('/api/auth/register', async (req, res) => {
    try {
      // Validate request body with Zod schema
      const userData = insertUserSchema.parse(req.body);
      
      // Check if email already exists
      const existingEmailUser = await storage.getUserByEmail(userData.email!);
      if (existingEmailUser) {
        return res.status(409).json({ message: "Email already exists" });
      }

      // Check if username already exists
      const existingUsernameUser = await storage.getUserByUsername(userData.username!);
      if (existingUsernameUser) {
        return res.status(409).json({ message: "Username already exists" });
      }

      const user = await storage.createAccount(userData);
      
      // Auto login after registration
      (req as any).session.userId = user.id;
      (req as any).session.userRole = user.role;
      
      const redirectTo = userData.role === 'creator' ? '/dashboard/creator' : '/dashboard/user';
      res.status(201).json({ success: true, user, redirectTo });
    } catch (error: any) {
      console.error("Registration error:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      // Validate request body with Zod schema
      const loginData = loginSchema.parse(req.body);

      const user = await storage.authenticateUser(loginData.emailOrUsername, loginData.password);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      (req as any).session.userId = user.id;
      (req as any).session.userRole = user.role;
      
      const redirectTo = user.role === 'creator' ? '/dashboard/creator' : '/dashboard/user';
      res.json({ success: true, user, redirectTo });
    } catch (error: any) {
      console.error("Login error:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      (req as any).session.destroy((err: any) => {
        if (err) {
          console.error("Logout error:", err);
          res.status(500).json({ message: "Logout failed" });
        } else {
          res.json({ success: true });
        }
      });
    } catch (error) {
      console.error("Logout error:", error);
      res.status(500).json({ message: "Logout failed" });
    }
  });

  // Middleware to check if user is authenticated
  const checkAuth = (req: any, res: any, next: any) => {
    if (req.session && req.session.userId) {
      next();
    } else {
      res.status(401).json({ message: "Unauthorized" });
    }
  };

  // Middleware to check if user is a creator
  const checkCreator = (req: any, res: any, next: any) => {
    if (req.session && req.session.userId && req.session.userRole === 'creator') {
      next();
    } else {
      res.status(403).json({ message: "Creator access required" });
    }
  };

  app.get('/api/auth/user', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Job routes
  app.get('/api/jobs', async (req, res) => {
    try {
      const { location, type, level, search } = req.query;
      
      if (search) {
        const jobs = await storage.searchJobs(search as string);
        res.json(jobs);
        return;
      }

      const filters: any = {};
      if (location) filters.location = location;
      if (type) filters.type = type;
      if (level) filters.level = level;

      const jobs = await storage.getJobs(filters);
      res.json(jobs);
    } catch (error) {
      console.error("Error fetching jobs:", error);
      res.status(500).json({ message: "Failed to fetch jobs" });
    }
  });

  app.get('/api/jobs/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const job = await storage.getJobById(id);
      if (!job) {
        return res.status(404).json({ message: "Job not found" });
      }
      res.json(job);
    } catch (error) {
      console.error("Error fetching job:", error);
      res.status(500).json({ message: "Failed to fetch job" });
    }
  });

  app.post('/api/jobs', checkCreator, async (req: any, res) => {
    try {
      const jobData = insertJobSchema.parse({
        ...req.body,
        posterId: req.session.userId
      });
      const job = await storage.createJob(jobData);
      res.status(201).json(job);
    } catch (error) {
      console.error("Error creating job:", error);
      res.status(500).json({ message: "Failed to create job" });
    }
  });

  app.delete('/api/jobs/:id', checkCreator, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const job = await storage.getJobById(id);
      
      if (!job) {
        return res.status(404).json({ message: "Job not found" });
      }
      
      // Check if user owns this job
      if (job.posterId !== req.session.userId) {
        return res.status(403).json({ message: "Not authorized to delete this job" });
      }
      
      await storage.deleteJob(id);
      res.json({ message: "Job deleted successfully" });
    } catch (error) {
      console.error("Error deleting job:", error);
      res.status(500).json({ message: "Failed to delete job" });
    }
  });

  // Course routes
  app.get('/api/courses', async (req, res) => {
    try {
      const { category, level, isFree } = req.query;
      const filters: any = {};
      if (category) filters.category = category;
      if (level) filters.level = level;
      if (isFree !== undefined) filters.isFree = isFree === 'true';

      const courses = await storage.getCourses(filters);
      res.json(courses);
    } catch (error) {
      console.error("Error fetching courses:", error);
      res.status(500).json({ message: "Failed to fetch courses" });
    }
  });

  app.get('/api/courses/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const course = await storage.getCourseById(id);
      if (!course) {
        return res.status(404).json({ message: "Course not found" });
      }
      res.json(course);
    } catch (error) {
      console.error("Error fetching course:", error);
      res.status(500).json({ message: "Failed to fetch course" });
    }
  });

  app.post('/api/courses', checkCreator, async (req: any, res) => {
    try {
      const courseData = insertCourseSchema.parse({
        ...req.body,
        instructorId: req.session.userId
      });
      const course = await storage.createCourse(courseData);
      res.status(201).json(course);
    } catch (error) {
      console.error("Error creating course:", error);
      res.status(500).json({ message: "Failed to create course" });
    }
  });

  app.delete('/api/courses/:id', checkCreator, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const course = await storage.getCourseById(id);
      
      if (!course) {
        return res.status(404).json({ message: "Course not found" });
      }
      
      // Check if user owns this course
      if (course.instructorId !== req.session.userId) {
        return res.status(403).json({ message: "Not authorized to delete this course" });
      }
      
      await storage.deleteCourse(id);
      res.json({ message: "Course deleted successfully" });
    } catch (error) {
      console.error("Error deleting course:", error);
      res.status(500).json({ message: "Failed to delete course" });
    }
  });

  // Content routes
  app.get('/api/content', async (req, res) => {
    try {
      const { type, category } = req.query;
      const filters: any = {};
      if (type) filters.type = type;
      if (category) filters.category = category;

      const content = await storage.getContent(filters);
      res.json(content);
    } catch (error) {
      console.error("Error fetching content:", error);
      res.status(500).json({ message: "Failed to fetch content" });
    }
  });

  app.get('/api/content/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const content = await storage.getContentById(id);
      if (!content) {
        return res.status(404).json({ message: "Content not found" });
      }
      
      // Increment views
      await storage.incrementContentViews(id);
      
      res.json(content);
    } catch (error) {
      console.error("Error fetching content:", error);
      res.status(500).json({ message: "Failed to fetch content" });
    }
  });

  app.post('/api/content', checkCreator, async (req: any, res) => {
    try {
      const contentData = insertContentSchema.parse({
        ...req.body,
        authorId: req.session.userId
      });
      const content = await storage.createContent(contentData);
      res.status(201).json(content);
    } catch (error) {
      console.error("Error creating content:", error);
      res.status(500).json({ message: "Failed to create content" });
    }
  });

  app.delete('/api/content/:id', checkCreator, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const content = await storage.getContentById(id);
      
      if (!content) {
        return res.status(404).json({ message: "Content not found" });
      }
      
      // Check if user owns this content
      if (content.authorId !== req.session.userId) {
        return res.status(403).json({ message: "Not authorized to delete this content" });
      }
      
      await storage.deleteContent(id);
      res.json({ message: "Content deleted successfully" });
    } catch (error) {
      console.error("Error deleting content:", error);
      res.status(500).json({ message: "Failed to delete content" });
    }
  });

  app.post('/api/content/:id/like', checkAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.incrementContentLikes(id);
      res.json({ message: "Content liked successfully" });
    } catch (error) {
      console.error("Error liking content:", error);
      res.status(500).json({ message: "Failed to like content" });
    }
  });

  // Event routes
  app.get('/api/events', async (req, res) => {
    try {
      const { type } = req.query;
      const filters: any = {};
      if (type) filters.type = type;

      const events = await storage.getEvents(filters);
      res.json(events);
    } catch (error) {
      console.error("Error fetching events:", error);
      res.status(500).json({ message: "Failed to fetch events" });
    }
  });

  app.get('/api/events/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const event = await storage.getEventById(id);
      if (!event) {
        return res.status(404).json({ message: "Event not found" });
      }
      res.json(event);
    } catch (error) {
      console.error("Error fetching event:", error);
      res.status(500).json({ message: "Failed to fetch event" });
    }
  });

  app.post('/api/events', checkCreator, async (req: any, res) => {
    try {
      const eventData = insertEventSchema.parse({
        ...req.body,
        organizerId: req.session.userId
      });
      const event = await storage.createEvent(eventData);
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating event:", error);
      res.status(500).json({ message: "Failed to create event" });
    }
  });

  app.delete('/api/events/:id', checkCreator, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const event = await storage.getEventById(id);
      
      if (!event) {
        return res.status(404).json({ message: "Event not found" });
      }
      
      // Check if user owns this event
      if (event.organizerId !== req.session.userId) {
        return res.status(403).json({ message: "Not authorized to delete this event" });
      }
      
      await storage.deleteEvent(id);
      res.json({ message: "Event deleted successfully" });
    } catch (error) {
      console.error("Error deleting event:", error);
      res.status(500).json({ message: "Failed to delete event" });
    }
  });

  // News routes
  app.get('/api/news', async (req, res) => {
    try {
      const { category } = req.query;
      const filters: any = {};
      if (category) filters.category = category;

      const news = await storage.getNews(filters);
      res.json(news);
    } catch (error) {
      console.error("Error fetching news:", error);
      res.status(500).json({ message: "Failed to fetch news" });
    }
  });

  app.get('/api/news/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const news = await storage.getNewsById(id);
      if (!news) {
        return res.status(404).json({ message: "News not found" });
      }
      
      // Increment views
      await storage.incrementNewsViews(id);
      
      res.json(news);
    } catch (error) {
      console.error("Error fetching news:", error);
      res.status(500).json({ message: "Failed to fetch news" });
    }
  });

  app.post('/api/news', checkCreator, async (req, res) => {
    try {
      const newsData = insertNewsSchema.parse(req.body);
      const news = await storage.createNews(newsData);
      res.status(201).json(news);
    } catch (error) {
      console.error("Error creating news:", error);
      res.status(500).json({ message: "Failed to create news" });
    }
  });

  // Platform statistics endpoint for live tracking
  app.get('/api/platform/stats', async (req, res) => {
    try {
      const [jobs, courses, content, events, news] = await Promise.all([
        storage.getJobs(),
        storage.getCourses(),
        storage.getContent(),
        storage.getEvents(),
        storage.getNews()
      ]);

      const stats = {
        totalJobs: jobs.length,
        totalCourses: courses.length,
        totalContent: content.length,
        totalEvents: events.length,
        totalNews: news.length,
        totalViews: content.reduce((sum, item) => sum + (item.views || 0), 0) + 
                   news.reduce((sum, item) => sum + (item.views || 0), 0),
        totalLikes: content.reduce((sum, item) => sum + (item.likes || 0), 0),
        totalEnrollments: courses.reduce((sum, course) => sum + (course.enrollmentCount || 0), 0),
        activeEvents: events.filter(event => event.isActive && new Date(event.endDate) > new Date()).length,
        breakingNews: news.filter(item => item.isBreaking).length
      };

      res.json(stats);
    } catch (error) {
      console.error("Error fetching platform statistics:", error);
      res.status(500).json({ message: "Failed to fetch platform statistics" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
