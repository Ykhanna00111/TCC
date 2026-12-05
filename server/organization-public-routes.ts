import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  organizationEvidenceStatuses,
  organizationIndustryValues,
  organizationTypeValues,
} from "@shared/schema";
import type { OpportunityRecord } from "./opportunity-routes";
import { publicOpportunity } from "./opportunity-routes";
import { requireAuth } from "./auth-middleware";
import { checkAuthRateLimits } from "./otp";

export interface PublicOrganizationRecord {
  id: string;
  name: string;
  website: string | null;
  description: string | null;
  industry: string | null;
  organizationType: string | null;
  headquartersCountry: string | null;
  headquartersCity: string | null;
  evidenceStatus: typeof organizationEvidenceStatuses[number];
}

export interface OrganizationPublicStorage {
  searchPublicOrganizations(
    filters: OrganizationDirectoryFilters,
  ): Promise<{ organizations: PublicOrganizationRecord[]; hasMore: boolean }>;
  getPublicOrganizationProfile(
    organizationId: string,
  ): Promise<{ organization: PublicOrganizationRecord; opportunities: OpportunityRecord[] } | undefined>;
  setPublicOrganizationProfile(
    userId: string,
    organizationId: string,
    enabled: boolean,
  ): Promise<boolean | undefined>;
}

export interface OrganizationDirectoryFilters {
  q?: string;
  industry?: string;
  organizationType?: string;
  country?: string;
  city?: string;
  limit: number;
  offset: number;
}

const organizationIdSchema = z.string().uuid();
const publicProfileUpdateSchema = z.object({ enabled: z.boolean() }).strict();
const directoryFilterText = z.string().trim().min(2).max(100).refine(
  (value) => !/[\u0000-\u001f\u007f]/.test(value),
  "Search filters contain invalid characters",
);
const directoryQuerySchema = z.object({
  q: directoryFilterText.optional(),
  industry: z.enum(organizationIndustryValues).optional(),
  organizationType: z.enum(organizationTypeValues).optional(),
  country: directoryFilterText.optional(),
  city: directoryFilterText.optional(),
  page: z.coerce.number().int().min(1).max(50).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export function createOrganizationPublicRouter(
  storage: OrganizationPublicStorage,
  authenticate: RequestHandler = requireAuth(),
  organizationRateLimit: (ip: string) => Promise<boolean> =
    (ip) => checkAuthRateLimits("organization-directory", ip, ip),
) {
  const router = Router();

  router.get("/organizations", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const parsed = directoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid organization search filters" });
    }

    let rateAllowed: boolean;
    try {
      rateAllowed = await organizationRateLimit(req.ip || "unknown");
    } catch (error) {
      console.error("Organization directory rate limit check failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(503).json({ message: "Organization discovery is temporarily unavailable" });
    }
    if (!rateAllowed) {
      return res.status(429).json({ message: "Too many organization searches. Please try again later." });
    }

    try {
      const { page, limit, ...filters } = parsed.data;
      const result = await storage.searchPublicOrganizations({
        ...filters,
        offset: (page - 1) * limit,
        limit,
      });
      return res.json({
        organizations: result.organizations,
        page,
        limit,
        hasMore: result.hasMore,
      });
    } catch (error) {
      console.error("Public organization search failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to search organizations" });
    }
  });

  router.get("/organizations/:organizationId", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const parsedOrganizationId = organizationIdSchema.safeParse(req.params.organizationId);
    if (!parsedOrganizationId.success) {
      return res.status(404).json({ message: "Organization not found" });
    }

    let rateAllowed: boolean;
    try {
      rateAllowed = await organizationRateLimit(req.ip || "unknown");
    } catch (error) {
      console.error("Public organization rate limit check failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(503).json({ message: "Organization profiles are temporarily unavailable" });
    }
    if (!rateAllowed) {
      return res.status(429).json({ message: "Too many organization requests. Please try again later." });
    }

    try {
      const result = await storage.getPublicOrganizationProfile(parsedOrganizationId.data);
      if (!result) return res.status(404).json({ message: "Organization not found" });
      return res.json({
        organization: result.organization,
        opportunities: result.opportunities.map(publicOpportunity),
      });
    } catch (error) {
      console.error("Public organization read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load organization profile" });
    }
  });

  router.patch(
    "/employer/organizations/:organizationId/public-profile",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const parsedOrganizationId = organizationIdSchema.safeParse(req.params.organizationId);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!parsedOrganizationId.success) {
        return res.status(404).json({ message: "Organization not found" });
      }

      const parsed = publicProfileUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid public profile setting" });
      }

      try {
        const enabled = await storage.setPublicOrganizationProfile(
          userId,
          parsedOrganizationId.data,
          parsed.data.enabled,
        );
        if (enabled === undefined) {
          return res.status(404).json({ message: "Organization not found" });
        }
        return res.json({ publicProfileEnabled: enabled });
      } catch (error) {
        console.error("Organization public profile setting failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to update public profile setting" });
      }
    },
  );

  return router;
}
