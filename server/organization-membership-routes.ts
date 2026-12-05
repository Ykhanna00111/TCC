import { createHash, randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  organizationInvitationCreateSchema,
  organizationInvitationTokenSchema,
  organizationMemberRoleChangeSchema,
} from "@shared/schema";
import { requireAuth } from "./auth-middleware";
import { checkAuthRateLimits } from "./otp";
import { sendOrganizationInvitationEmail } from "./email";
import type {
  InvitationStorageResult,
  OrganizationMembershipStorage,
} from "./organization-membership-storage";

const organizationIdSchema = z.string().min(1).max(128).refine(
  (value) => value === value.trim() && !value.includes("\0"),
);
const uuidSchema = z.string().uuid();
const membershipIdSchema = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number)
  .refine((value) => Number.isSafeInteger(value) && value <= 2147483647);
const ownershipTransferSchema = z.object({
  targetUserId: z.string().trim().min(1).max(128).refine((value) => !value.includes("\0")),
}).strict();
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface OrganizationMembershipRouteDependencies {
  createToken?: () => string;
  sendInvitation?: (email: string, organizationName: string, token: string) => Promise<boolean>;
  invitationRateLimit?: (userId: string, ip: string) => Promise<boolean>;
}

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invitationResponse(result: InvitationStorageResult) {
  if (result.kind !== "ok") return undefined;
  const { id, role, status, expiresAt, createdAt } = result.invitation;
  return { id, role, status, expiresAt, createdAt };
}

async function deliverInvitation(
  result: InvitationStorageResult,
  token: string,
  sendInvitation: NonNullable<OrganizationMembershipRouteDependencies["sendInvitation"]>,
  storage: OrganizationMembershipStorage,
) {
  if (result.kind !== "ok") return result.kind;
  let sent = false;
  try {
    sent = await sendInvitation(result.invitation.email, result.organizationName, token);
  } catch (error) {
    console.error("Organization invitation delivery failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
  if (sent) return "sent";
  await storage.markInvitationDeliveryFailed(result.invitation.id);
  return "delivery_failed";
}

function invitationError(res: Parameters<RequestHandler>[1], kind: InvitationStorageResult["kind"]) {
  if (kind === "conflict") return res.status(409).json({ message: "An invitation cannot be created for this member." });
  if (kind === "expired") return res.status(410).json({ message: "Invitation has expired." });
  return res.status(404).json({ message: "Organization or invitation not found." });
}

export function createOrganizationMembershipRouter(
  storage: OrganizationMembershipStorage,
  authenticate: RequestHandler = requireAuth(),
  dependencies: OrganizationMembershipRouteDependencies = {},
) {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  const createToken = dependencies.createToken ?? (() => randomBytes(32).toString("base64url"));
  const sendInvitation = dependencies.sendInvitation ?? sendOrganizationInvitationEmail;
  const invitationRateLimit = dependencies.invitationRateLimit ??
    ((userId, ip) => checkAuthRateLimits("organization-invitation", userId, ip));
  const requireUser: RequestHandler = (req, res, next) => {
    if (!req.authUser?.id) return res.status(401).json({ message: "Unauthorized" });
    next();
  };

  router.get(
    "/employer/organizations/:organizationId/members",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
      try {
        const members = await storage.listMembers(req.authUser!.id, organizationId.data);
        if (!members) return res.status(404).json({ message: "Organization not found" });
        return res.json(members);
      } catch (error) {
        console.error("Organization member list failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to load organization members" });
      }
    },
  );

  router.patch(
    "/employer/organizations/:organizationId/members/:membershipId",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const membershipId = membershipIdSchema.safeParse(req.params.membershipId);
      const input = organizationMemberRoleChangeSchema.safeParse(req.body);
      if (!organizationId.success || !membershipId.success || !input.success) {
        return res.status(400).json({ message: "Invalid membership update" });
      }
      try {
        const result = await storage.changeMemberRole(
          req.authUser!.id,
          organizationId.data,
          membershipId.data,
          input.data.role,
        );
        if (result === "not_found") return res.status(404).json({ message: "Organization member not found" });
        if (result === "last_owner") return res.status(409).json({ message: "The organization must retain an active owner." });
        if (result === "conflict") return res.status(409).json({ message: "The membership role was not changed." });
        return res.json({ updated: true });
      } catch (error) {
        console.error("Organization member role update failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to update organization member" });
      }
    },
  );

  router.delete(
    "/employer/organizations/:organizationId/members/:membershipId",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const membershipId = membershipIdSchema.safeParse(req.params.membershipId);
      if (!organizationId.success || !membershipId.success) {
        return res.status(404).json({ message: "Organization member not found" });
      }
      try {
        const result = await storage.revokeMember(
          req.authUser!.id,
          organizationId.data,
          membershipId.data,
        );
        if (result === "not_found") return res.status(404).json({ message: "Organization member not found" });
        if (result === "last_owner") return res.status(409).json({ message: "The organization must retain an active owner." });
        if (result === "conflict") return res.status(409).json({ message: "The membership is not active." });
        return res.json({ revoked: true });
      } catch (error) {
        console.error("Organization membership revocation failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to revoke organization member" });
      }
    },
  );

  router.post(
    "/employer/organizations/:organizationId/ownership-transfer",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const input = ownershipTransferSchema.safeParse(req.body);
      if (!organizationId.success || !input.success) {
        return res.status(400).json({ message: "Invalid ownership transfer" });
      }
      try {
        const result = await storage.transferOwnership(
          req.authUser!.id,
          organizationId.data,
          input.data.targetUserId,
        );
        if (result !== "ok") return res.status(404).json({ message: "Organization or member not found" });
        return res.json({ transferred: true });
      } catch (error) {
        console.error("Organization ownership transfer failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to transfer organization ownership" });
      }
    },
  );

  router.get(
    "/employer/organizations/:organizationId/invitations",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      if (!organizationId.success) return res.status(404).json({ message: "Organization not found" });
      try {
        const invitations = await storage.listInvitations(req.authUser!.id, organizationId.data);
        if (!invitations) return res.status(404).json({ message: "Organization not found" });
        return res.json({ invitations });
      } catch (error) {
        console.error("Organization invitation list failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to load organization invitations" });
      }
    },
  );

  router.post(
    "/employer/organizations/:organizationId/invitations",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const input = organizationInvitationCreateSchema.safeParse(req.body);
      if (!organizationId.success || !input.success) {
        return res.status(400).json({ message: "Invalid organization invitation" });
      }
      try {
        if (!await invitationRateLimit(req.authUser!.id, req.ip || "unknown")) {
          return res.status(429).json({ message: "Too many invitation requests. Try again later." });
        }
        const token = createToken();
        const result = await storage.createInvitation(req.authUser!.id, organizationId.data, {
          ...input.data,
          tokenHash: hashInvitationToken(token),
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        });
        if (result.kind !== "ok") return invitationError(res, result.kind);
        if (await deliverInvitation(result, token, sendInvitation, storage) !== "sent") {
          return res.status(503).json({ message: "Invitation email could not be delivered. The invitation was invalidated." });
        }
        return res.status(201).json({ invitation: invitationResponse(result) });
      } catch (error) {
        console.error("Organization invitation creation failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to create organization invitation" });
      }
    },
  );

  router.post(
    "/employer/organizations/:organizationId/invitations/:invitationId/reissue",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const invitationId = uuidSchema.safeParse(req.params.invitationId);
      if (!organizationId.success || !invitationId.success) {
        return res.status(404).json({ message: "Invitation not found" });
      }
      try {
        if (!await invitationRateLimit(req.authUser!.id, req.ip || "unknown")) {
          return res.status(429).json({ message: "Too many invitation requests. Try again later." });
        }
        const token = createToken();
        const result = await storage.reissueInvitation(
          req.authUser!.id,
          organizationId.data,
          invitationId.data,
          { tokenHash: hashInvitationToken(token), expiresAt: new Date(Date.now() + INVITATION_TTL_MS) },
        );
        if (result.kind !== "ok") return invitationError(res, result.kind);
        if (await deliverInvitation(result, token, sendInvitation, storage) !== "sent") {
          return res.status(503).json({ message: "Invitation email could not be delivered. The replacement invitation was invalidated." });
        }
        return res.status(201).json({ invitation: invitationResponse(result) });
      } catch (error) {
        console.error("Organization invitation reissue failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to reissue organization invitation" });
      }
    },
  );

  router.delete(
    "/employer/organizations/:organizationId/invitations/:invitationId",
    authenticate,
    requireUser,
    async (req, res) => {
      const organizationId = organizationIdSchema.safeParse(req.params.organizationId);
      const invitationId = uuidSchema.safeParse(req.params.invitationId);
      if (!organizationId.success || !invitationId.success) {
        return res.status(404).json({ message: "Invitation not found" });
      }
      try {
        const result = await storage.revokeInvitation(
          req.authUser!.id,
          organizationId.data,
          invitationId.data,
        );
        if (result === "not_found") return res.status(404).json({ message: "Invitation not found" });
        if (result === "expired") return res.status(410).json({ message: "Invitation has expired." });
        return res.json({ revoked: true });
      } catch (error) {
        console.error("Organization invitation revocation failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to revoke organization invitation" });
      }
    },
  );

  router.post(
    "/organization-invitations/accept",
    authenticate,
    requireUser,
    async (req, res) => {
      const input = organizationInvitationTokenSchema.safeParse(req.body);
      if (!input.success) return res.status(404).json({ message: "Invitation not found or no longer valid." });
      try {
        if (!await invitationRateLimit(req.authUser!.id, req.ip || "unknown")) {
          return res.status(429).json({ message: "Too many invitation requests. Try again later." });
        }
        const accepted = await storage.acceptInvitation(
          req.authUser!.id,
          hashInvitationToken(input.data.token),
        );
        if (!accepted) return res.status(404).json({ message: "Invitation not found or no longer valid." });
        return res.json({ accepted: true, organizationId: accepted.organizationId, role: accepted.role });
      } catch (error) {
        console.error("Organization invitation acceptance failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to accept organization invitation" });
      }
    },
  );

  router.post(
    "/organization-invitations/decline",
    authenticate,
    requireUser,
    async (req, res) => {
      const input = organizationInvitationTokenSchema.safeParse(req.body);
      if (!input.success) return res.status(404).json({ message: "Invitation not found or no longer valid." });
      try {
        if (!await invitationRateLimit(req.authUser!.id, req.ip || "unknown")) {
          return res.status(429).json({ message: "Too many invitation requests. Try again later." });
        }
        const declined = await storage.declineInvitation(
          req.authUser!.id,
          hashInvitationToken(input.data.token),
        );
        if (!declined) return res.status(404).json({ message: "Invitation not found or no longer valid." });
        return res.json({ declined: true });
      } catch (error) {
        console.error("Organization invitation decline failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(500).json({ message: "Unable to decline organization invitation" });
      }
    },
  );

  return router;
}
