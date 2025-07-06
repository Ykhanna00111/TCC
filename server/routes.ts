import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertJobSchema, insertCourseSchema, insertContentSchema, insertEventSchema, insertNewsSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Dual login system
  app.post('/api/auth/login/user', async (req, res) => {
    try {
      // Login as regular user
      const user = await storage.getUser("user_demo");
      if (user) {
        (req as any).session.userId = user.id;
        (req as any).session.userRole = user.role;
        res.json({ success: true, user, redirectTo: '/dashboard/user' });
      } else {
        res.status(401).json({ message: "User not found" });
      }
    } catch (error) {
      console.error("User login error:", error);
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.post('/api/auth/login/creator', async (req, res) => {
    try {
      // Login as content creator
      const user = await storage.getUser("creator_demo");
      if (user) {
        (req as any).session.userId = user.id;
        (req as any).session.userRole = user.role;
        res.json({ success: true, user, redirectTo: '/dashboard/creator' });
      } else {
        res.status(401).json({ message: "Creator not found" });
      }
    } catch (error) {
      console.error("Creator login error:", error);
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

  app.post('/api/jobs', checkCreator, async (req, res) => {
    try {
      const jobData = insertJobSchema.parse({
        ...req.body,
        creatorId: req.session.userId
      });
      const job = await storage.createJob(jobData);
      res.status(201).json(job);
    } catch (error) {
      console.error("Error creating job:", error);
      res.status(500).json({ message: "Failed to create job" });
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

  app.post('/api/courses', isAuthenticated, async (req: any, res) => {
    try {
      const courseData = insertCourseSchema.parse({
        ...req.body,
        instructorId: req.user.claims.sub
      });
      const course = await storage.createCourse(courseData);
      res.status(201).json(course);
    } catch (error) {
      console.error("Error creating course:", error);
      res.status(500).json({ message: "Failed to create course" });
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

  app.post('/api/content', isAuthenticated, async (req: any, res) => {
    try {
      const contentData = insertContentSchema.parse({
        ...req.body,
        authorId: req.user.claims.sub
      });
      const content = await storage.createContent(contentData);
      res.status(201).json(content);
    } catch (error) {
      console.error("Error creating content:", error);
      res.status(500).json({ message: "Failed to create content" });
    }
  });

  app.post('/api/content/:id/like', isAuthenticated, async (req, res) => {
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

  app.post('/api/events', isAuthenticated, async (req, res) => {
    try {
      const eventData = insertEventSchema.parse(req.body);
      const event = await storage.createEvent(eventData);
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating event:", error);
      res.status(500).json({ message: "Failed to create event" });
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

  app.post('/api/news', isAuthenticated, async (req, res) => {
    try {
      const newsData = insertNewsSchema.parse(req.body);
      const news = await storage.createNews(newsData);
      res.status(201).json(news);
    } catch (error) {
      console.error("Error creating news:", error);
      res.status(500).json({ message: "Failed to create news" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
