import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCourseSchema, insertContentSchema, insertEventSchema, insertNewsSchema, insertUserSchema, loginSchema, passwordChangeSchema, profileUpdateSchema, insertAnnouncementSchema } from "@shared/schema";
import { createProfessionalProfileRouter } from "./professional-profile-routes";
import { createOrganizationProfileRouter } from "./organization-profile-routes";
import { createOrganizationMembershipRouter } from "./organization-membership-routes";
import { createOrganizationPublicRouter } from "./organization-public-routes";
import { createOrganizationEvidenceRouter } from "./organization-evidence-routes";
import { createOrganizationIntegrationRouter } from "./organization-integration-routes";
import { createOpportunityRouter } from "./opportunity-routes";
import { opportunityStorage } from "./opportunity-storage";
import { organizationMembershipStorage } from "./organization-membership-storage";
import {
  checkAuthRateLimits,
  generateOTP,
  getOTPHashSecret,
  hashOTP,
  hashRegistrationPassword,
  normalizeEmail,
  resendPendingRegistration,
  storePendingRegistration,
  verifyAndCreateAccount,
} from "./otp";
import { sendOTPEmail } from "./email";
import { clearSessionCookie } from "./session";
import { enforceSameOrigin } from "./csrf";
import { canViewResource, loadCurrentUser, requireAuth, requireRole } from "./auth-middleware";
import { decideNewsPublication } from "./news-publishing";
import { getRoleHomePath } from "@shared/auth-routing";

const MAX_PG_INT = 2147483647;
function parseIdParam(idStr: string): number | null {
  if (!/^\d+$/.test(idStr)) return null;
  const id = Number(idStr);
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_PG_INT) return null;
  return id;
}

function sanitizeSearchInput(input: string): string | null {
  if (input.includes('\0') || input.includes('\x00')) return null;
  return input;
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/api", enforceSameOrigin);
  app.use("/api", loadCurrentUser((userId) => storage.getUser(userId)));
  const checkAuth = requireAuth();
  const checkCreator = requireRole(["creator"], "Creator access required");
  const checkAdmin = requireRole(["admin"], "Admin access required");
  const checkCreatorOrAdmin = requireRole(
    ["creator", "admin"],
    "Creator or Admin access required",
  );
  app.use("/api", createProfessionalProfileRouter(storage, checkAuth));
  app.use("/api", createOrganizationProfileRouter(opportunityStorage, checkAuth));
  app.use("/api", createOrganizationMembershipRouter(organizationMembershipStorage, checkAuth));
  app.use("/api", createOrganizationPublicRouter(opportunityStorage, checkAuth));
  app.use("/api", createOrganizationEvidenceRouter(opportunityStorage, checkAuth, checkAdmin));
  app.use("/api", createOrganizationIntegrationRouter(opportunityStorage, checkAuth));
  app.use("/api", createOpportunityRouter(opportunityStorage, checkAuth));

  const genericOtpMessage =
    "If the registration can be processed, a verification code will be sent.";

  // Step 1: Send OTP to email for verification
  app.post('/api/auth/send-otp', async (req, res) => {
    try {
      const { email, username, password, firstName, lastName } = req.body;

      if (
        typeof email !== "string" ||
        typeof username !== "string" ||
        typeof password !== "string" ||
        typeof firstName !== "string" ||
        typeof lastName !== "string"
      ) {
        return res.status(400).json({ message: "All fields are required" });
      }

      const normalizedEmail = normalizeEmail(email);
      const safeRole = req.body.role === 'creator' ? 'creator' : 'user';
      const userData = insertUserSchema.parse({
        ...req.body,
        email: normalizedEmail,
        username: username.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role: safeRole,
      });

      const rateAllowed = await checkAuthRateLimits(
        "registration",
        normalizedEmail,
        req.ip || "unknown",
      );
      if (!rateAllowed) {
        return res.status(429).json({ message: genericOtpMessage });
      }

      const otp = generateOTP();
      const hashSecret = getOTPHashSecret();
      const passwordHash = await hashRegistrationPassword(userData.password);
      const stored = await storePendingRegistration(
        {
          email: normalizedEmail,
          username: userData.username,
          passwordHash,
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: safeRole,
        },
        hashOTP(normalizedEmail, otp, hashSecret),
      );

      if (stored) {
        const emailSent = await sendOTPEmail(normalizedEmail, otp);
        if (!emailSent) {
          return res.status(503).json({ message: "Verification email could not be sent. Please retry." });
        }
      }

      res.json({ success: true, message: genericOtpMessage });
    } catch (error: any) {
      console.error("Send OTP request failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Failed to send verification code" });
    }
  });

  // Step 2: Verify OTP and complete registration
  app.post('/api/auth/verify-otp', async (req, res) => {
    try {
      const { email, otp } = req.body;
      
      if (typeof email !== "string" || typeof otp !== "string" || !email || !otp) {
        return res.status(400).json({ message: "Email and OTP are required" });
      }

      if (typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
        return res.status(400).json({ message: "Verification could not be completed. Request a new code." });
      }

      const normalizedEmail = normalizeEmail(email);
      const rateAllowed = await checkAuthRateLimits(
        "verification",
        normalizedEmail,
        req.ip || "unknown",
      );
      if (!rateAllowed) {
        return res.status(429).json({ message: "Verification could not be completed. Request a new code." });
      }

      const verified = await verifyAndCreateAccount(
        normalizedEmail,
        otp,
        getOTPHashSecret(),
      );
      if (!verified) {
        return res.status(400).json({ message: "Verification could not be completed. Request a new code." });
      }
      res.status(201).json({ success: true, message: "Account created successfully. Please login." });
    } catch (error: any) {
      console.error("OTP verification failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      res.status(500).json({ message: "Verification failed. Please try again." });
    }
  });

  // Resend OTP - only regenerates OTP for existing pending registration
  app.post('/api/auth/resend-otp', async (req, res) => {
    try {
      const { email } = req.body;
      
      if (typeof email !== "string" || !email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const normalizedEmail = normalizeEmail(email);
      const rateAllowed = await checkAuthRateLimits(
        "registration",
        normalizedEmail,
        req.ip || "unknown",
      );
      if (!rateAllowed) {
        return res.status(429).json({ message: genericOtpMessage });
      }

      const newOtp = generateOTP();
      const updated = await resendPendingRegistration(
        normalizedEmail,
        hashOTP(normalizedEmail, newOtp, getOTPHashSecret()),
      );
      if (updated && !(await sendOTPEmail(normalizedEmail, newOtp))) {
        return res.status(503).json({ message: "Verification email could not be sent. Please retry." });
      }

      res.json({ success: true, message: genericOtpMessage });
    } catch (error: any) {
      console.error("Resend OTP request failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      res.status(500).json({ message: "Unable to process verification request." });
    }
  });

  // Direct registration endpoint is disabled - OTP verification is required
  app.post('/api/auth/register', async (req, res) => {
    return res.status(403).json({ 
      message: "Direct registration is disabled. Please use email verification to sign up." 
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      // Validate request body with Zod schema
      const loginData = loginSchema.parse(req.body);

      const rateAllowed = await checkAuthRateLimits(
        "login",
        loginData.emailOrUsername.trim().toLowerCase(),
        req.ip || "unknown",
      );
      if (!rateAllowed) {
        return res.status(429).json({ message: "Too many login attempts. Please try again later." });
      }

      const user = await storage.authenticateUser(loginData.emailOrUsername, loginData.password);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      req.session.regenerate((regenerateError) => {
        if (regenerateError) {
          console.error("Session regeneration failed", {
            errorName: regenerateError.name,
          });
          return res.status(500).json({ message: "Login failed" });
        }

        req.session.userId = user.id;
        req.session.save((saveError) => {
          if (saveError) {
            console.error("Session persistence failed", { errorName: saveError.name });
            return res.status(500).json({ message: "Login failed" });
          }

          const { password: _password, ...safeUser } = user;
          const redirectTo = getRoleHomePath(user.role);
          res.json({ success: true, user: safeUser, redirectTo });
        });
      });
    } catch (error: any) {
      console.error("Login request failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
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
      if (!req.session?.userId) {
        clearSessionCookie(res);
        return res.json({ success: true });
      }
      req.session.destroy((err) => {
        if (err) {
          console.error("Logout session destruction failed", { errorName: err.name });
          res.status(500).json({ message: "Logout failed" });
        } else {
          clearSessionCookie(res);
          res.json({ success: true });
        }
      });
    } catch (error) {
      console.error("Logout failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      res.status(500).json({ message: "Logout failed" });
    }
  });

  app.get('/api/auth/user', checkAuth, async (req: any, res) => {
    try {
      const user = req.authUser;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const { password: _password, ...safeUser } = user;
      return res.json(safeUser);
    } catch (error) {
      console.error("Error fetching user", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Password change endpoint
  app.post('/api/auth/change-password', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const passwordData = passwordChangeSchema.parse(req.body);
      
      const success = await storage.changeUserPassword(
        userId, 
        passwordData.currentPassword, 
        passwordData.newPassword
      );
      
      if (!success) {
        return res.status(400).json({ message: "Current password is incorrect" });
      }
      
      res.json({ success: true, message: "Password changed successfully" });
    } catch (error: any) {
      console.error("Password change failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Failed to change password" });
    }
  });

  // Profile update endpoint
  app.patch('/api/auth/profile', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const profileData = profileUpdateSchema.parse(req.body);
      
      const updatedUser = await storage.updateUserProfile(userId, profileData);
      const { password: _, ...safeUser } = updatedUser as any;
      res.json({ success: true, user: safeUser });
    } catch (error: any) {
      console.error("Profile update failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  // Job routes
  app.get('/api/jobs', async (req: any, res) => {
    try {
      const { location, type, level, search } = req.query;
      for (const value of [location, type, level, search]) {
        if (value !== undefined && (typeof value !== "string" || value.length > 200 || sanitizeSearchInput(value) === null)) {
          return res.status(400).json({ message: "Invalid opportunity search filter" });
        }
      }
      let rateAllowed: boolean;
      try {
        const ip = req.ip || "unknown";
        rateAllowed = await checkAuthRateLimits("discovery", ip, ip);
      } catch (error) {
        console.error("Public job compatibility rate limit check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
        return res.status(503).json({ message: "Opportunity discovery is temporarily unavailable" });
      }
      if (!rateAllowed) return res.status(429).json({ message: "Too many opportunity searches. Please try again later." });
      const opportunities = await opportunityStorage.searchPublicOpportunities({
        ...(typeof search === "string" && search ? { q: search } : {}),
        ...(typeof location === "string" && location ? { location } : {}),
        ...(typeof type === "string" && type ? { type } : {}),
        ...(typeof level === "string" && level ? { level } : {}),
        sort: "newest",
        limit: 50,
        offset: 0,
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(opportunities.map((opportunity) => ({
        id: opportunity.id,
        title: opportunity.title,
        company: opportunity.company,
        location: opportunity.location,
        salary: opportunity.salary,
        type: opportunity.type,
        workType: opportunity.workType,
        level: opportunity.level,
        description: opportunity.description,
        requirements: opportunity.requirements,
        isActive: opportunity.isActive,
        status: "approved",
        createdAt: opportunity.publishedAt,
      })));
    } catch (error) {
      console.error("Public job compatibility read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      res.status(500).json({ message: "Failed to fetch public opportunities" });
    }
  });

  app.get('/api/jobs/:id', async (req, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      let rateAllowed: boolean;
      try {
        const ip = req.ip || "unknown";
        rateAllowed = await checkAuthRateLimits("discovery", ip, ip);
      } catch (error) {
        console.error("Public job compatibility rate limit check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
        return res.status(503).json({ message: "Opportunity details are temporarily unavailable" });
      }
      if (!rateAllowed) return res.status(429).json({ message: "Too many opportunity requests. Please try again later." });
      const opportunity = await opportunityStorage.getPublicOpportunity(id);
      if (!opportunity) return res.status(404).json({ message: "Job not found" });
      res.setHeader("Cache-Control", "no-store");
      res.json({
        id: opportunity.id,
        title: opportunity.title,
        company: opportunity.company,
        location: opportunity.location,
        salary: opportunity.salary,
        type: opportunity.type,
        workType: opportunity.workType,
        level: opportunity.level,
        description: opportunity.description,
        requirements: opportunity.requirements,
        isActive: opportunity.isActive,
        status: "approved",
        createdAt: opportunity.publishedAt,
      });
    } catch (error) {
      console.error("Public job compatibility read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      res.status(500).json({ message: "Failed to fetch public opportunity" });
    }
  });

  app.post('/api/jobs', (_req, res) => res.status(410).json({ message: "Use the organization opportunity workflow" }));
  app.delete('/api/jobs/:id', (_req, res) => res.status(410).json({ message: "Use the opportunity lifecycle controls" }));

  // Course routes
  app.get('/api/courses', async (req: any, res) => {
    try {
      const { category, level, isFree } = req.query;
      const filters: any = {};
      if (category) filters.category = category;
      if (level) filters.level = level;
      if (isFree !== undefined) filters.isFree = isFree === 'true';

      // Only show approved content to regular users, all content to admins
      if (req.authUser?.role === 'admin') {
        filters.showAll = true;
      } else {
        filters.status = 'approved';
      }

      const courses = await storage.getCourses(filters);
      res.json(courses);
    } catch (error) {
      console.error("Error fetching courses:", error);
      res.status(500).json({ message: "Failed to fetch courses" });
    }
  });

  app.get('/api/courses/:id', async (req, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const course = await storage.getCourseById(id);
      if (
        !course ||
        !canViewResource(
          req.authUser,
          course.instructorId,
          course.status === "approved" && course.isPublished === true,
        )
      ) {
        return res.status(404).json({ message: "Course not found" });
      }
      res.json(course);
    } catch (error) {
      console.error("Error fetching course:", error);
      res.status(500).json({ message: "Failed to fetch course" });
    }
  });

  app.post('/api/courses', checkCreatorOrAdmin, async (req: any, res) => {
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

  app.delete('/api/courses/:id', checkCreatorOrAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const course = await storage.getCourseById(id);
      
      if (!course) {
        return res.status(404).json({ message: "Course not found" });
      }
      
      // Check if user owns this course or is admin
      if (course.instructorId !== req.session.userId && req.authUser?.role !== 'admin') {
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
  app.get('/api/content', async (req: any, res) => {
    try {
      const { type, category } = req.query;
      const filters: any = {};
      if (type) filters.type = type;
      if (category) filters.category = category;

      // Only show approved content to regular users, all content to admins
      if (req.authUser?.role === 'admin') {
        filters.showAll = true;
      } else {
        filters.status = 'approved';
      }

      const contentItems = await storage.getContent(filters);
      const organizationNames = await opportunityStorage.getPublicOrganizationAttributions(
        contentItems.flatMap((item) => item.organizationId ? [item.organizationId] : []),
      );
      res.json(contentItems.map((item) => {
        const { organizationId, ...publicItem } = item;
        return {
          ...publicItem,
          organizationName: organizationId ? organizationNames[organizationId] ?? null : null,
        };
      }));
    } catch (error) {
      console.error("Error fetching content:", error);
      res.status(500).json({ message: "Failed to fetch content" });
    }
  });

  app.get('/api/content/:id', async (req, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const content = await storage.getContentById(id);
      if (
        !content ||
        !canViewResource(
          req.authUser,
          content.authorId,
          content.status === "approved" && content.isPublished === true,
        )
      ) {
        return res.status(404).json({ message: "Content not found" });
      }
      
      // Increment views
      await storage.incrementContentViews(id);
      
      const organizationNames = content.organizationId
        ? await opportunityStorage.getPublicOrganizationAttributions([content.organizationId])
        : {};
      const { organizationId, ...publicItem } = content;
      res.json({
        ...publicItem,
        organizationName: organizationId ? organizationNames[organizationId] ?? null : null,
      });
    } catch (error) {
      console.error("Error fetching content:", error);
      res.status(500).json({ message: "Failed to fetch content" });
    }
  });

  app.post('/api/content', checkCreatorOrAdmin, async (req: any, res) => {
    try {
      const contentData = insertContentSchema.parse({
        ...req.body,
        organizationId: null,
        authorId: req.session.userId,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        isPublished: false,
      });
      const content = await storage.createContent(contentData);
      res.status(201).json(content);
    } catch (error) {
      console.error("Error creating content:", error);
      res.status(500).json({ message: "Failed to create content" });
    }
  });

  app.delete('/api/content/:id', checkCreatorOrAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const content = await storage.getContentById(id);
      
      if (!content) {
        return res.status(404).json({ message: "Content not found" });
      }
      
      // Check if user owns this content or is admin
      if (content.authorId !== req.session.userId && req.authUser?.role !== 'admin') {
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
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      await storage.incrementContentLikes(id);
      res.json({ message: "Content liked successfully" });
    } catch (error) {
      console.error("Error liking content:", error);
      res.status(500).json({ message: "Failed to like content" });
    }
  });

  // Event routes
  app.get('/api/events', async (req: any, res) => {
    try {
      const { type } = req.query;
      const filters: any = {};
      if (type) filters.type = type;

      // Only show approved content to regular users, all content to admins
      if (req.authUser?.role === 'admin') {
        filters.showAll = true;
      } else {
        filters.status = 'approved';
      }

      const eventItems = await storage.getEvents(filters);
      const organizationNames = await opportunityStorage.getPublicOrganizationAttributions(
        eventItems.flatMap((event) => event.organizationId ? [event.organizationId] : []),
      );
      res.json(eventItems.map((event) => {
        const { organizationId, ...publicEvent } = event;
        return {
          ...publicEvent,
          organizationName: organizationId ? organizationNames[organizationId] ?? null : null,
        };
      }));
    } catch (error) {
      console.error("Error fetching events:", error);
      res.status(500).json({ message: "Failed to fetch events" });
    }
  });

  app.get('/api/events/:id', async (req, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const event = await storage.getEventById(id);
      if (
        !event ||
        !canViewResource(
          req.authUser,
          event.organizerId,
          event.status === "approved" && event.isActive === true,
        )
      ) {
        return res.status(404).json({ message: "Event not found" });
      }
      const organizationNames = event.organizationId
        ? await opportunityStorage.getPublicOrganizationAttributions([event.organizationId])
        : {};
      const { organizationId, ...publicEvent } = event;
      res.json({
        ...publicEvent,
        organizationName: organizationId ? organizationNames[organizationId] ?? null : null,
      });
    } catch (error) {
      console.error("Error fetching event:", error);
      res.status(500).json({ message: "Failed to fetch event" });
    }
  });

  app.post('/api/events', checkCreatorOrAdmin, async (req: any, res) => {
    try {
      const eventData = insertEventSchema.parse({
        ...req.body,
        organizationId: null,
        organizerId: req.session.userId,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
      });
      const event = await storage.createEvent(eventData);
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating event:", error);
      res.status(500).json({ message: "Failed to create event" });
    }
  });

  app.delete('/api/events/:id', checkCreatorOrAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const event = await storage.getEventById(id);
      
      if (!event) {
        return res.status(404).json({ message: "Event not found" });
      }
      
      // Check if user owns this event or is admin
      if (event.organizerId !== req.session.userId && req.authUser?.role !== 'admin') {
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

      const news = await storage.getNews({
        ...filters,
        showAll: req.authUser?.role === "admin",
      });
      res.json(news);
    } catch (error) {
      console.error("Error fetching news:", error);
      res.status(500).json({ message: "Failed to fetch news" });
    }
  });

  app.get('/api/news/:id', async (req, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const news = await storage.getNewsById(id);
      if (
        !news ||
        !canViewResource(
          req.authUser,
          undefined,
          news.isPublished === true,
        )
      ) {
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

  app.post('/api/news', checkCreatorOrAdmin, async (req, res) => {
    try {
      const submittedNews = insertNewsSchema.parse(req.body);
      const publication = decideNewsPublication(
        req.authUser?.role,
        submittedNews.isPublished,
      );
      if (!publication.authorized) {
        return res.status(403).json({ message: "Only administrators can publish news" });
      }

      const newsData = {
        ...submittedNews,
        isPublished: publication.isPublished,
      };
      const news = await storage.createNews(newsData);
      res.status(201).json(news);
    } catch (error) {
      console.error("Error creating news:", error);
      res.status(500).json({ message: "Failed to create news" });
    }
  });

  app.put('/api/news/:id', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const existing = await storage.getNewsById(id);
      if (!existing) {
        return res.status(404).json({ message: "News not found" });
      }
      const submittedNews = insertNewsSchema.partial().parse(req.body);
      const publication = decideNewsPublication(
        req.authUser?.role,
        submittedNews.isPublished,
      );
      if (!publication.authorized) {
        return res.status(403).json({ message: "Only administrators can publish news" });
      }
      const newsData = {
        ...submittedNews,
        ...(submittedNews.isPublished !== undefined
          ? { isPublished: publication.isPublished }
          : {}),
      };
      const updatedNews = await storage.updateNews(id, newsData);
      res.json(updatedNews);
    } catch (error) {
      console.error("Error updating news:", error);
      res.status(500).json({ message: "Failed to update news" });
    }
  });

  app.delete('/api/news/:id', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const existing = await storage.getNewsById(id);
      if (!existing) {
        return res.status(404).json({ message: "News not found" });
      }
      await storage.deleteNews(id);
      res.json({ message: "News deleted successfully" });
    } catch (error) {
      console.error("Error deleting news:", error);
      res.status(500).json({ message: "Failed to delete news" });
    }
  });

  app.post('/api/news/:id/like', checkAuth, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const currentNews = await storage.getNewsById(id);
      if (
        !currentNews ||
        !canViewResource(
          req.authUser,
          undefined,
          currentNews.isPublished === true,
        )
      ) {
        return res.status(404).json({ message: "News not found" });
      }
      await storage.incrementNewsLikes(id);
      const updatedNews = await storage.getNewsById(id);
      res.json(updatedNews);
    } catch (error) {
      console.error("Error liking news:", error);
      res.status(500).json({ message: "Failed to like news" });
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

  // Profile statistics routes
  app.get('/api/user/profile/stats', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      let stats = await storage.getProfileStats(userId);
      
      if (!stats) {
        // Create initial profile stats
        stats = await storage.createProfileStats({ userId });
      }
      
      res.json(stats);
    } catch (error) {
      console.error("Error fetching profile stats:", error);
      res.status(500).json({ message: "Failed to fetch profile statistics" });
    }
  });

  app.post('/api/user/profile/view/:targetUserId', checkAuth, async (req: any, res) => {
    try {
      const targetUserId = req.params.targetUserId;
      const viewerId = req.session.userId;
      
      // Don't increment view count for own profile
      if (targetUserId !== viewerId) {
        await storage.incrementProfileViews(targetUserId);
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error incrementing profile views:", error);
      res.status(500).json({ message: "Failed to update profile views" });
    }
  });

  // User activity routes
  app.get('/api/user/activities', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const limit = parseInt(req.query.limit as string) || 20;
      const activities = await storage.getUserActivities(userId, limit);
      res.json(activities);
    } catch (error) {
      console.error("Error fetching user activities:", error);
      res.status(500).json({ message: "Failed to fetch user activities" });
    }
  });

  app.post('/api/user/track-activity', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { type, action, targetId, targetTitle, targetCategory, metadata } = req.body;
      
      await storage.trackActivity(userId, type, action, targetId, targetTitle, targetCategory, metadata);
      res.json({ success: true });
    } catch (error) {
      console.error("Error tracking activity:", error);
      res.status(500).json({ message: "Failed to track activity" });
    }
  });

  // Saved jobs routes
  app.get('/api/user/saved-jobs', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const savedJobs = await storage.getSavedJobs(userId);
      res.json(savedJobs);
    } catch (error) {
      console.error("Error fetching saved jobs:", error);
      res.status(500).json({ message: "Failed to fetch saved jobs" });
    }
  });

  app.post('/api/user/save-job/:jobId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const jobId = parseIdParam(req.params.jobId);
      if (jobId === null) return res.status(400).json({ message: "Invalid job ID" });
      
      const savedJob = await storage.saveJob(userId, jobId);
      res.status(201).json(savedJob);
    } catch (error) {
      console.error("Error saving job:", error);
      res.status(500).json({ message: "Failed to save job" });
    }
  });

  app.delete('/api/user/save-job/:jobId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const jobId = parseIdParam(req.params.jobId);
      if (jobId === null) return res.status(400).json({ message: "Invalid job ID" });
      
      await storage.unsaveJob(userId, jobId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error unsaving job:", error);
      res.status(500).json({ message: "Failed to unsave job" });
    }
  });

  app.get('/api/user/job-saved/:jobId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const jobId = parseIdParam(req.params.jobId);
      if (jobId === null) return res.status(400).json({ message: "Invalid job ID" });
      
      const isSaved = await storage.isJobSaved(userId, jobId);
      res.json({ isSaved });
    } catch (error) {
      console.error("Error checking saved job:", error);
      res.status(500).json({ message: "Failed to check job save status" });
    }
  });

  // Course enrollment routes
  app.get('/api/user/enrollments', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const enrollments = await storage.getCourseEnrollments(userId);
      res.json(enrollments);
    } catch (error) {
      console.error("Error fetching course enrollments:", error);
      res.status(500).json({ message: "Failed to fetch course enrollments" });
    }
  });

  app.post('/api/user/enroll-course/:courseId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const courseId = parseIdParam(req.params.courseId);
      if (courseId === null) return res.status(400).json({ message: "Invalid course ID" });
      
      const enrollment = await storage.enrollInCourse(userId, courseId);
      res.status(201).json(enrollment);
    } catch (error) {
      console.error("Error enrolling in course:", error);
      res.status(500).json({ message: "Failed to enroll in course" });
    }
  });

  app.post('/api/user/complete-course/:courseId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const courseId = parseIdParam(req.params.courseId);
      if (courseId === null) return res.status(400).json({ message: "Invalid course ID" });
      const { rating } = req.body;
      
      const enrollment = await storage.completeCourse(userId, courseId, rating);
      res.json(enrollment);
    } catch (error) {
      console.error("Error completing course:", error);
      res.status(500).json({ message: "Failed to complete course" });
    }
  });

  app.put('/api/user/course-progress/:courseId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const courseId = parseIdParam(req.params.courseId);
      if (courseId === null) return res.status(400).json({ message: "Invalid course ID" });
      const { progress } = req.body;
      
      const enrollment = await storage.updateCourseProgress(userId, courseId, progress);
      res.json(enrollment);
    } catch (error) {
      console.error("Error updating course progress:", error);
      res.status(500).json({ message: "Failed to update course progress" });
    }
  });

  app.get('/api/user/course-enrolled/:courseId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const courseId = parseIdParam(req.params.courseId);
      if (courseId === null) return res.status(400).json({ message: "Invalid course ID" });
      
      const isEnrolled = await storage.isEnrolledInCourse(userId, courseId);
      res.json({ isEnrolled });
    } catch (error) {
      console.error("Error checking course enrollment:", error);
      res.status(500).json({ message: "Failed to check course enrollment status" });
    }
  });

  // Event registration routes
  app.get('/api/user/event-registrations', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const registrations = await storage.getEventRegistrations(userId);
      res.json(registrations);
    } catch (error) {
      console.error("Error fetching event registrations:", error);
      res.status(500).json({ message: "Failed to fetch event registrations" });
    }
  });

  app.post('/api/user/register-event/:eventId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const eventId = parseIdParam(req.params.eventId);
      if (eventId === null) return res.status(400).json({ message: "Invalid event ID" });
      
      const registration = await storage.registerForEvent(userId, eventId);
      res.status(201).json(registration);
    } catch (error) {
      console.error("Error registering for event:", error);
      res.status(500).json({ message: "Failed to register for event" });
    }
  });

  app.post('/api/user/attend-event/:eventId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const eventId = parseIdParam(req.params.eventId);
      if (eventId === null) return res.status(400).json({ message: "Invalid event ID" });
      const { rating } = req.body;
      
      const registration = await storage.attendEvent(userId, eventId, rating);
      res.json(registration);
    } catch (error) {
      console.error("Error attending event:", error);
      res.status(500).json({ message: "Failed to attend event" });
    }
  });

  app.get('/api/user/event-registered/:eventId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const eventId = parseIdParam(req.params.eventId);
      if (eventId === null) return res.status(400).json({ message: "Invalid event ID" });
      
      const isRegistered = await storage.isRegisteredForEvent(userId, eventId);
      res.json({ isRegistered });
    } catch (error) {
      console.error("Error checking event registration:", error);
      res.status(500).json({ message: "Failed to check event registration status" });
    }
  });

  // Dashboard session tracking routes
  app.post('/api/user/start-session', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { page } = req.body;
      
      const session = await storage.startDashboardSession(userId, page);
      res.status(201).json(session);
    } catch (error) {
      console.error("Error starting dashboard session:", error);
      res.status(500).json({ message: "Failed to start session" });
    }
  });

  app.post('/api/user/end-session/:sessionId', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const sessionId = parseIdParam(req.params.sessionId);
      if (sessionId === null) return res.status(400).json({ message: "Invalid session ID" });
      
      await storage.endDashboardSession(userId, sessionId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error ending dashboard session:", error);
      res.status(500).json({ message: "Failed to end session" });
    }
  });

  app.put('/api/user/update-session/:sessionId', checkAuth, async (req: any, res) => {
    try {
      const sessionId = parseIdParam(req.params.sessionId);
      if (sessionId === null) return res.status(400).json({ message: "Invalid session ID" });
      const { timeSpentMinutes } = req.body;
      if (
        !Number.isInteger(timeSpentMinutes) ||
        timeSpentMinutes < 0 ||
        timeSpentMinutes > 24 * 60
      ) {
        return res.status(400).json({ message: "Invalid session duration" });
      }

      await storage.updateSessionTime(req.session.userId, sessionId, timeSpentMinutes);
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating session time:", error);
      res.status(500).json({ message: "Failed to update session time" });
    }
  });

  // Admin moderation routes
  app.get('/api/admin/pending-content', checkAdmin, async (req: any, res) => {
    try {
      const { type } = req.query; // job, course, content, event
      const pendingContent = await storage.getPendingContent(type);
      res.json(pendingContent);
    } catch (error) {
      console.error("Error fetching pending content:", error);
      res.status(500).json({ message: "Failed to fetch pending content" });
    }
  });

  app.post('/api/admin/approve-content', checkAdmin, async (req: any, res) => {
    try {
      const { contentType, contentId } = req.body;
      const moderatorId = req.session.userId;
      
      const result = await storage.approveContent(contentType, contentId, moderatorId);
      res.json(result);
    } catch (error) {
      console.error("Error approving content:", error);
      res.status(500).json({ message: "Failed to approve content" });
    }
  });

  app.post('/api/admin/reject-content', checkAdmin, async (req: any, res) => {
    try {
      const { contentType, contentId, rejectionReason } = req.body;
      const moderatorId = req.session.userId;
      
      const result = await storage.rejectContent(contentType, contentId, moderatorId, rejectionReason);
      res.json(result);
    } catch (error) {
      console.error("Error rejecting content:", error);
      res.status(500).json({ message: "Failed to reject content" });
    }
  });

  app.get('/api/admin/moderation-history', checkAdmin, async (req: any, res) => {
    try {
      const { limit = 50, offset = 0, contentType, moderatorId } = req.query;
      const filters: any = {};
      if (contentType) filters.contentType = contentType;
      if (moderatorId) filters.moderatorId = moderatorId;
      
      const history = await storage.getModerationHistory(filters, parseInt(limit as string), parseInt(offset as string));
      res.json(history);
    } catch (error) {
      console.error("Error fetching moderation history:", error);
      res.status(500).json({ message: "Failed to fetch moderation history" });
    }
  });

  app.get('/api/admin/moderation-stats', checkAdmin, async (req: any, res) => {
    try {
      const stats = await storage.getModerationStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching moderation stats:", error);
      res.status(500).json({ message: "Failed to fetch moderation stats" });
    }
  });

  // Creator routes to view their own content (including pending/rejected)
  app.get('/api/creator/my-content', checkCreator, async (req: any, res) => {
    try {
      const creatorId = req.session.userId;
      const { type, status } = req.query;
      
      const content = await storage.getCreatorContent(creatorId, type, status);
      res.json(content);
    } catch (error) {
      console.error("Error fetching creator content:", error);
      res.status(500).json({ message: "Failed to fetch creator content" });
    }
  });

  // User announcements routes
  app.get('/api/user/announcements', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      
      // Get user from database to check role
      const users = await storage.getUser(userId);
      
      if (!users) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const announcements = await storage.getAnnouncementsForUser(userId);
      res.json(announcements);
    } catch (error) {
      console.error("Error fetching user announcements:", error);
      res.status(500).json({ message: "Failed to fetch announcements" });
    }
  });

  app.post('/api/user/announcements/:id/dismiss', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const announcementId = parseIdParam(req.params.id);
      if (announcementId === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      
      const interaction = await storage.dismissAnnouncement(userId, announcementId);
      // Ensure we increment dismissals here as well if not already done in storage
      // storage.dismissAnnouncement already calls incrementAnnouncementDismissals
      res.json(interaction);
    } catch (error) {
      console.error("Error dismissing announcement:", error);
      res.status(500).json({ message: "Failed to dismiss announcement" });
    }
  });

  app.post('/api/user/announcements/:id/view', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const announcementId = parseIdParam(req.params.id);
      if (announcementId === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      
      await storage.markAnnouncementAsViewed(userId, announcementId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error marking announcement as viewed:", error);
      res.status(500).json({ message: "Failed to mark announcement as viewed" });
    }
  });

  // Announcement routes - Admin only for management
  app.get('/api/admin/announcements', checkAdmin, async (req: any, res) => {
    try {
      const { status, targetAudience, type } = req.query;
      const filters: any = {};
      if (status) filters.status = status;
      if (targetAudience) filters.targetAudience = targetAudience;
      if (type) filters.type = type;
      
      const announcements = await storage.getAnnouncements(filters);
      res.json(announcements);
    } catch (error) {
      console.error("Error fetching announcements:", error);
      res.status(500).json({ message: "Failed to fetch announcements" });
    }
  });

  app.get('/api/admin/announcements/:id', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const announcement = await storage.getAnnouncementById(id);
      if (!announcement) {
        return res.status(404).json({ message: "Announcement not found" });
      }
      res.json(announcement);
    } catch (error) {
      console.error("Error fetching announcement:", error);
      res.status(500).json({ message: "Failed to fetch announcement" });
    }
  });

  app.post('/api/admin/announcements', checkAdmin, async (req: any, res) => {
    try {
      const announcementData = insertAnnouncementSchema.parse({
        ...req.body,
        createdBy: req.session.userId
      });
      
      const announcement = await storage.createAnnouncement(announcementData);
      res.status(201).json(announcement);
    } catch (error: any) {
      console.error("Error creating announcement:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map((e: any) => e.message) 
        });
      }
      res.status(500).json({ message: "Failed to create announcement" });
    }
  });

  app.patch('/api/admin/announcements/:id', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const updateData = req.body;
      
      const announcement = await storage.updateAnnouncement(id, updateData);
      res.json(announcement);
    } catch (error) {
      console.error("Error updating announcement:", error);
      res.status(500).json({ message: "Failed to update announcement" });
    }
  });

  app.delete('/api/admin/announcements/:id', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      await storage.deleteAnnouncement(id);
      res.json({ message: "Announcement deleted successfully" });
    } catch (error) {
      console.error("Error deleting announcement:", error);
      res.status(500).json({ message: "Failed to delete announcement" });
    }
  });

  app.patch('/api/admin/announcements/:id/archive', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const announcement = await storage.archiveAnnouncement(id);
      res.json(announcement);
    } catch (error) {
      console.error("Error archiving announcement:", error);
      res.status(500).json({ message: "Failed to archive announcement" });
    }
  });

  app.get('/api/admin/announcements/:id/analytics', checkAdmin, async (req: any, res) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const analytics = await storage.getAnnouncementAnalytics(id);
      if (!analytics) {
        return res.status(404).json({ message: "Announcement not found" });
      }
      res.json(analytics);
    } catch (error) {
      console.error("Error fetching announcement analytics:", error);
      res.status(500).json({ message: "Failed to fetch announcement analytics" });
    }
  });

  // User announcement routes - View announcements for current user
  app.get('/api/announcements', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const announcements = await storage.getAnnouncementsForUser(userId);
      res.json(announcements);
    } catch (error) {
      console.error("Error fetching user announcements:", error);
      res.status(500).json({ message: "Failed to fetch announcements" });
    }
  });

  // User interaction routes
  app.post('/api/announcements/:id/view', checkAuth, async (req: any, res) => {
    try {
      const announcementId = parseIdParam(req.params.id);
      if (announcementId === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const userId = req.session.userId;
      
      const interaction = await storage.markAnnouncementAsViewed(userId, announcementId);
      await storage.incrementAnnouncementViews(announcementId);
      
      res.json(interaction);
    } catch (error) {
      console.error("Error marking announcement as viewed:", error);
      res.status(500).json({ message: "Failed to mark announcement as viewed" });
    }
  });

  app.post('/api/announcements/:id/click', checkAuth, async (req: any, res) => {
    try {
      const announcementId = parseIdParam(req.params.id);
      if (announcementId === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const userId = req.session.userId;
      
      const interaction = await storage.markAnnouncementAsClicked(userId, announcementId);
      await storage.incrementAnnouncementClicks(announcementId);
      
      res.json(interaction);
    } catch (error) {
      console.error("Error marking announcement as clicked:", error);
      res.status(500).json({ message: "Failed to mark announcement as clicked" });
    }
  });

  app.post('/api/announcements/:id/dismiss', checkAuth, async (req: any, res) => {
    try {
      const announcementId = parseIdParam(req.params.id);
      if (announcementId === null) {
        return res.status(400).json({ message: "Invalid ID" });
      }
      const userId = req.session.userId;
      
      const interaction = await storage.dismissAnnouncement(userId, announcementId);
      await storage.incrementAnnouncementDismissals(announcementId);
      
      res.json(interaction);
    } catch (error) {
      console.error("Error dismissing announcement:", error);
      res.status(500).json({ message: "Failed to dismiss announcement" });
    }
  });

  app.get('/api/announcements/dismissed', checkAuth, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const dismissed = await storage.getDismissedAnnouncements(userId);
      res.json(dismissed);
    } catch (error) {
      console.error("Error fetching dismissed announcements:", error);
      res.status(500).json({ message: "Failed to fetch dismissed announcements" });
    }
  });

  // Live registration tracking routes for admin dashboard
  app.get('/api/admin/live-registration-stats', checkAdmin, async (req: any, res) => {
    try {
      const stats = await storage.getLiveRegistrationStats();
      res.json(stats);
    } catch (error) {
      console.error('Error fetching live registration stats:', error);
      res.status(500).json({ message: 'Failed to fetch registration stats' });
    }
  });

  app.get('/api/admin/recent-registrations', checkAdmin, async (req: any, res) => {
    try {
      const hoursRaw = parseInt(req.query.hours as string);
      const hours = (isNaN(hoursRaw) || hoursRaw < 1 || hoursRaw > 720) ? 24 : hoursRaw;
      const registrations = await storage.getRecentRegistrations(hours);
      res.json(registrations);
    } catch (error) {
      console.error('Error fetching recent registrations:', error);
      res.status(500).json({ message: 'Failed to fetch recent registrations' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
