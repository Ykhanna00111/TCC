import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  organizationContentCreateSchema,
  organizationContentUpdateSchema,
  organizationEventCreateSchema,
  organizationEventUpdateSchema,
  type Content,
  type Event,
  type OrganizationContentCreate,
  type OrganizationContentUpdate,
  type OrganizationEventCreate,
  type OrganizationEventUpdate,
} from "@shared/schema";
import { requireAuth } from "./auth-middleware";

export type OrganizationEventView = Pick<
  Event,
  | "id"
  | "title"
  | "description"
  | "type"
  | "location"
  | "startDate"
  | "endDate"
  | "prizePool"
  | "registrationUrl"
  | "imageUrl"
  | "status"
  | "isActive"
>;
export type OrganizationContentView = Pick<
  Content,
  | "id"
  | "title"
  | "description"
  | "type"
  | "category"
  | "content"
  | "imageUrl"
  | "videoUrl"
  | "promotionUrl"
  | "externalLink"
  | "status"
  | "isPublished"
  | "createdAt"
>;

export interface OrganizationIntegrationStorage {
  listOrganizationEvents(
    userId: string,
    organizationId: string,
    limit: number,
  ): Promise<{ events: OrganizationEventView[]; hasMore: boolean } | undefined>;
  listOrganizationContent(
    userId: string,
    organizationId: string,
    limit: number,
  ): Promise<{ content: OrganizationContentView[]; hasMore: boolean } | undefined>;
  createOrganizationEvent(
    userId: string,
    organizationId: string,
    input: OrganizationEventCreate,
  ): Promise<Event | undefined>;
  updateOrganizationEvent(
    userId: string,
    organizationId: string,
    eventId: number,
    input: OrganizationEventUpdate,
  ): Promise<Event | undefined>;
  deleteOrganizationEvent(
    userId: string,
    organizationId: string,
    eventId: number,
  ): Promise<boolean | undefined>;
  createOrganizationContent(
    userId: string,
    organizationId: string,
    input: OrganizationContentCreate,
  ): Promise<Content | undefined>;
  updateOrganizationContent(
    userId: string,
    organizationId: string,
    contentId: number,
    input: OrganizationContentUpdate,
  ): Promise<Content | undefined>;
  deleteOrganizationContent(
    userId: string,
    organizationId: string,
    contentId: number,
  ): Promise<boolean | undefined>;
  setOrganizationContentPublished(
    userId: string,
    organizationId: string,
    contentId: number,
    published: boolean,
  ): Promise<boolean | undefined>;
  getPublicOrganizationAttributions(organizationIds: string[]): Promise<Record<string, string>>;
}

const organizationIdSchema = z.string().uuid();
const resourceIdSchema = z.number().int().positive().max(2147483647);

function parseResourceId(value: string) {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return resourceIdSchema.safeParse(parsed).success ? parsed : null;
}

export function createOrganizationIntegrationRouter(
  storage: OrganizationIntegrationStorage,
  authenticate: RequestHandler = requireAuth(),
) {
  const router = Router();

  router.get("/employer/organizations/:organizationId/events", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
    try {
      const result = await storage.listOrganizationEvents(userId, organizationId.data, 50);
      if (!result) return res.status(404).json({ message: "Organization not found" });
      return res.json(result);
    } catch (error) {
      console.error("Organization event list read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load organization events" });
    }
  });

  router.post("/employer/organizations/:organizationId/events", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
    const input = organizationEventCreateSchema.safeParse(req.body);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
    if (!input.success) return res.status(400).json({ message: "Invalid organization event details" });

    try {
      const event = await storage.createOrganizationEvent(userId, organizationId.data, input.data);
      if (!event) return res.status(404).json({ message: "Organization not found" });
      return res.status(201).json({ event });
    } catch (error) {
      console.error("Organization event creation failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to create organization event" });
    }
  });

  router.patch(
    "/employer/organizations/:organizationId/events/:eventId",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const eventId = parseResourceId(req.params.eventId);
      const input = organizationEventUpdateSchema.safeParse(req.body);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success || eventId === null) {
        return res.status(404).json({ message: "Organization event not found" });
      }
      if (!input.success) return res.status(400).json({ message: "Invalid organization event update" });

      try {
        const event = await storage.updateOrganizationEvent(
          userId,
          organizationId.data,
          eventId,
          input.data,
        );
        if (!event) return res.status(404).json({ message: "Organization event not found" });
        return res.json({ event });
      } catch (error) {
        console.error("Organization event update failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to update organization event" });
      }
    },
  );

  router.delete(
    "/employer/organizations/:organizationId/events/:eventId",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const eventId = parseResourceId(req.params.eventId);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success || eventId === null) {
        return res.status(404).json({ message: "Organization event not found" });
      }
      try {
        const deleted = await storage.deleteOrganizationEvent(userId, organizationId.data, eventId);
        if (!deleted) return res.status(404).json({ message: "Organization event not found" });
        return res.json({ message: "Organization event archived" });
      } catch (error) {
        console.error("Organization event archive failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to archive organization event" });
      }
    },
  );

  router.post("/employer/organizations/:organizationId/content", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
    const input = organizationContentCreateSchema.safeParse(req.body);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
    if (!input.success) return res.status(400).json({ message: "Invalid organization content details" });

    try {
      const content = await storage.createOrganizationContent(userId, organizationId.data, input.data);
      if (!content) return res.status(404).json({ message: "Organization not found" });
      return res.status(201).json({ content });
    } catch (error) {
      console.error("Organization content creation failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to create organization content" });
    }
  });

  router.get("/employer/organizations/:organizationId/content", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
    try {
      const result = await storage.listOrganizationContent(userId, organizationId.data, 50);
      if (!result) return res.status(404).json({ message: "Organization not found" });
      return res.json(result);
    } catch (error) {
      console.error("Organization content list read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load organization content" });
    }
  });

  router.patch(
    "/employer/organizations/:organizationId/content/:contentId",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const contentId = parseResourceId(req.params.contentId);
      const input = organizationContentUpdateSchema.safeParse(req.body);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success || contentId === null) {
        return res.status(404).json({ message: "Organization content not found" });
      }
      if (!input.success) return res.status(400).json({ message: "Invalid organization content update" });

      try {
        const content = await storage.updateOrganizationContent(
          userId,
          organizationId.data,
          contentId,
          input.data,
        );
        if (!content) return res.status(404).json({ message: "Organization content not found" });
        return res.json({ content });
      } catch (error) {
        console.error("Organization content update failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to update organization content" });
      }
    },
  );

  router.delete(
    "/employer/organizations/:organizationId/content/:contentId",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const contentId = parseResourceId(req.params.contentId);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success || contentId === null) {
        return res.status(404).json({ message: "Organization content not found" });
      }
      try {
        const deleted = await storage.deleteOrganizationContent(userId, organizationId.data, contentId);
        if (!deleted) return res.status(404).json({ message: "Organization content not found" });
        return res.json({ message: "Organization content unpublished" });
      } catch (error) {
        console.error("Organization content unpublish failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to unpublish organization content" });
      }
    },
  );

  router.patch(
    "/employer/organizations/:organizationId/content/:contentId/publication",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const contentId = parseResourceId(req.params.contentId);
      const input = z.object({ published: z.boolean() }).strict().safeParse(req.body);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success || contentId === null) {
        return res.status(404).json({ message: "Organization content not found" });
      }
      if (!input.success) return res.status(400).json({ message: "Invalid publication setting" });

      try {
        const updated = await storage.setOrganizationContentPublished(
          userId,
          organizationId.data,
          contentId,
          input.data.published,
        );
        if (!updated) return res.status(404).json({ message: "Organization content not found" });
        return res.json({ published: input.data.published });
      } catch (error) {
        console.error("Organization content publication change failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to update organization content publication" });
      }
    },
  );

  return router;
}
