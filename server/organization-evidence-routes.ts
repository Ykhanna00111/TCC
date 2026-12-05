import { Router, type RequestHandler } from "express";
import { isIP } from "node:net";
import { z } from "zod";
import {
  organizationEvidenceReviewSchema,
  organizationEvidenceSubmissionSchema,
  organizationEvidenceSubmissionStatuses,
  type OrganizationEvidenceReviewInput,
  type OrganizationEvidenceSubmission,
  type OrganizationEvidenceSubmissionInput,
} from "@shared/schema";
import { requireAuth, requireRole } from "./auth-middleware";
import { checkAuthRateLimits } from "./otp";

type EvidenceResponse = Pick<
  OrganizationEvidenceSubmission,
  | "id"
  | "organizationId"
  | "evidenceType"
  | "issuer"
  | "referenceCode"
  | "referenceUrl"
  | "expiresAt"
  | "status"
  | "reviewerUserId"
  | "reviewNotes"
  | "submittedAt"
  | "reviewedAt"
  | "createdAt"
  | "updatedAt"
>;

export interface OrganizationEvidenceStorage {
  listOrganizationEvidence(
    userId: string,
    organizationId: string,
    limit: number,
  ): Promise<{ evidence: EvidenceResponse[]; hasMore: boolean } | undefined>;
  submitOrganizationEvidence(
    userId: string,
    organizationId: string,
    input: OrganizationEvidenceSubmissionInput,
  ): Promise<
    | { kind: "ok"; evidence: EvidenceResponse }
    | { kind: "not_found" }
    | { kind: "conflict" }
    | { kind: "invalid_expiry" }
  >;
  listEvidenceForReview(
    status: string | undefined,
    limit: number,
    offset: number,
  ): Promise<{ evidence: Array<EvidenceResponse & { organizationName: string }>; hasMore: boolean }>;
  reviewOrganizationEvidence(
    reviewerUserId: string,
    evidenceId: string,
    input: OrganizationEvidenceReviewInput,
  ): Promise<
    | { kind: "ok"; evidence: EvidenceResponse }
    | { kind: "not_found" }
    | { kind: "organization_member" }
    | { kind: "conflict" }
    | { kind: "invalid_expiry" }
  >;
}

const organizationIdSchema = z.string().uuid();
const evidenceIdSchema = z.string().uuid();
const reviewQuerySchema = z.object({
  status: z.enum(organizationEvidenceSubmissionStatuses).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();
const ORGANIZATION_EVIDENCE_LIST_LIMIT = 50;

function isPublicEvidenceReference(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    !hostname.includes(".")
  ) return false;

  const ipVersion = isIP(hostname.replace(/^\[|\]$/g, ""));
  if (ipVersion === 4) {
    const octets = hostname.split(".").map(Number);
    const [first, second] = octets;
    if (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      first >= 224 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    ) return false;
  }
  if (ipVersion === 6) {
    const address = hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const firstHextet = Number.parseInt(address.split(":")[0] || "0", 16);
    if (firstHextet < 0x2000 || firstHextet > 0x3fff || address.startsWith("2001:db8:")) {
      return false;
    }
  }
  return true;
}

export function createOrganizationEvidenceRouter(
  storage: OrganizationEvidenceStorage,
  authenticate: RequestHandler = requireAuth(),
  platformReviewer: RequestHandler = requireRole(["admin"], "Platform administrator access required"),
  evidenceRateLimit: (userId: string, ip: string) => Promise<boolean> =
    (userId, ip) => checkAuthRateLimits("organization-evidence", userId, ip),
) {
  const router = Router();

  router.get(
    "/employer/organizations/:organizationId/evidence",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });

      try {
        const result = await storage.listOrganizationEvidence(
          userId,
          organizationId.data,
          ORGANIZATION_EVIDENCE_LIST_LIMIT,
        );
        if (!result) return res.status(404).json({ message: "Organization not found" });
        return res.json(result);
      } catch (error) {
        console.error("Organization evidence read failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to load organization evidence" });
      }
    },
  );

  router.post(
    "/employer/organizations/:organizationId/evidence",
    authenticate,
    async (req, res) => {
      const userId = req.authUser?.id;
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
      const parsed = organizationEvidenceSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          message: "Invalid organization evidence",
          errors: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
      }
      if (parsed.data.referenceUrl && !isPublicEvidenceReference(parsed.data.referenceUrl)) {
        return res.status(400).json({ message: "Evidence references must use a public HTTPS address" });
      }

      let rateAllowed: boolean;
      try {
        rateAllowed = await evidenceRateLimit(userId, req.ip || "unknown");
      } catch (error) {
        console.error("Organization evidence rate limit check failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(503).json({ message: "Evidence submission is temporarily unavailable" });
      }
      if (!rateAllowed) {
        return res.status(429).json({ message: "Too many evidence submissions. Please try again later." });
      }

      try {
        const result = await storage.submitOrganizationEvidence(
          userId,
          organizationId.data,
          parsed.data,
        );
        if (result.kind === "not_found") return res.status(404).json({ message: "Organization not found" });
        if (result.kind === "conflict") {
          return res.status(409).json({ message: "An active evidence review is already in progress" });
        }
        if (result.kind === "invalid_expiry") {
          return res.status(400).json({ message: "Evidence expiry must be in the future" });
        }
        return res.status(201).json({ evidence: result.evidence });
      } catch (error) {
        console.error("Organization evidence submission failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to submit organization evidence" });
      }
    },
  );

  router.get("/admin/organization-evidence", platformReviewer, async (req, res) => {
    const parsed = reviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid evidence review filters" });
    }

    try {
      const { page, limit, status } = parsed.data;
      const result = await storage.listEvidenceForReview(status, limit, (page - 1) * limit);
      return res.json({ ...result, page, limit });
    } catch (error) {
      console.error("Organization evidence review queue read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load the evidence review queue" });
    }
  });

  router.patch(
    "/admin/organization-evidence/:evidenceId/review",
    platformReviewer,
    async (req, res) => {
      const evidenceId = evidenceIdSchema.safeParse(req.params.evidenceId);
      if (!evidenceId.success) return res.status(404).json({ message: "Evidence submission not found" });
      const parsed = organizationEvidenceReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          message: "Invalid evidence review decision",
          errors: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
      }
      const reviewerUserId = req.authUser?.id;
      if (!reviewerUserId) return res.status(401).json({ message: "Unauthorized" });

      try {
        const result = await storage.reviewOrganizationEvidence(
          reviewerUserId,
          evidenceId.data,
          parsed.data,
        );
        if (result.kind === "not_found") {
          return res.status(404).json({ message: "Evidence submission not found" });
        }
        if (result.kind === "organization_member") {
          return res.status(404).json({ message: "Evidence submission not found" });
        }
        if (result.kind === "conflict") {
          return res.status(409).json({ message: "Evidence submission cannot transition to that status" });
        }
        if (result.kind === "invalid_expiry") {
          return res.status(400).json({ message: "Evidence expiry does not permit that decision" });
        }
        return res.json({ evidence: result.evidence });
      } catch (error) {
        console.error("Organization evidence review failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to save the evidence review decision" });
      }
    },
  );

  return router;
}
