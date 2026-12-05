import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  organizationEvidenceStatuses,
  type OrganizationProfileUpdate,
} from "@shared/schema";
import { organizationProfileUpdateSchema } from "@shared/schema";
import {
  hasAnyOrganizationPermission,
  hasOrganizationPermission,
} from "./organization-permissions";
import { requireAuth } from "./auth-middleware";

export interface OrganizationProfileRecord {
  id: string;
  name: string;
  website: string | null;
  description: string | null;
  industry: string | null;
  organizationType: string | null;
  headquartersCountry: string | null;
  headquartersCity: string | null;
  logoUrl: string | null;
  publicProfileEnabled: boolean;
  evidenceStatus: typeof organizationEvidenceStatuses[number];
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationProfileStorage {
  getOrganizationProfile(
    userId: string,
    organizationId: string,
  ): Promise<{ organization: OrganizationProfileRecord; role: unknown; status: unknown } | undefined>;
  updateOrganizationProfile(
    userId: string,
    organizationId: string,
    input: OrganizationProfileUpdate,
  ): Promise<OrganizationProfileRecord | undefined>;
}

const organizationIdSchema = z.string().min(1).max(128).refine(
  (value) => value === value.trim() && !value.includes("\0"),
);

export function createOrganizationProfileRouter(
  storage: OrganizationProfileStorage,
  authenticate: RequestHandler = requireAuth(),
) {
  const router = Router();

  router.get("/employer/organizations/:organizationId/profile", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const parsedOrganizationId = organizationIdSchema.safeParse(req.params.organizationId);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!parsedOrganizationId.success) {
      return res.status(404).json({ message: "Organization not found" });
    }

    try {
      const access = await storage.getOrganizationProfile(userId, parsedOrganizationId.data);
      if (!access || !hasAnyOrganizationPermission(access)) {
        return res.status(404).json({ message: "Organization not found" });
      }
      return res.json({
        organization: access.organization,
        permissions: {
          canManageProfile: hasOrganizationPermission(
            access,
            "organization.profile.manage",
          ),
          canManageMembers: hasOrganizationPermission(
            access,
            "organization.members.manage",
          ),
          canManageSettings: hasOrganizationPermission(
            access,
            "organization.settings.manage",
          ),
          canSubmitEvidence: hasOrganizationPermission(
            access,
            "organization.evidence.submit",
          ),
          canManageEvents: hasOrganizationPermission(
            access,
            "organization.events.manage",
          ),
          canManageContent: hasOrganizationPermission(
            access,
            "organization.content.manage",
          ),
          canTransferOwnership: hasOrganizationPermission(
            access,
            "organization.ownership.transfer",
          ),
        },
      });
    } catch (error) {
      console.error("Organization profile read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load organization profile" });
    }
  });

  router.patch("/employer/organizations/:organizationId/profile", authenticate, async (req, res) => {
    const userId = req.authUser?.id;
    const parsedOrganizationId = organizationIdSchema.safeParse(req.params.organizationId);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    if (!parsedOrganizationId.success) {
      return res.status(404).json({ message: "Organization not found" });
    }
    const parsed = organizationProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid organization profile",
        errors: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    try {
      const organization = await storage.updateOrganizationProfile(
        userId,
        parsedOrganizationId.data,
        parsed.data,
      );
      if (!organization) return res.status(404).json({ message: "Organization not found" });
      return res.json({ organization });
    } catch (error) {
      console.error("Organization profile update failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to save organization profile" });
    }
  });

  return router;
}
