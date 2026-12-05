import { organizationInvitations } from "@shared/schema";
import { and, eq, gt, lte } from "drizzle-orm";
import { writeSystemInvitationExpiryAudit, writeUserAuditEvent } from "./organization-audit";

export async function expireInvitationRows(executor: any, organizationId: string, now: Date) {
  const expired = await executor.update(organizationInvitations)
    .set({ status: "expired", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.status, "pending"),
      lte(organizationInvitations.expiresAt, now),
    ))
    .returning({ id: organizationInvitations.id });

  for (const invitation of expired) {
    await writeSystemInvitationExpiryAudit(executor, {
      organizationId,
      invitationId: invitation.id,
    });
  }
}

export async function expireInvitation(
  executor: any,
  organizationId: string,
  invitationId: string,
  now: Date,
): Promise<boolean> {
  const [expired] = await executor.update(organizationInvitations)
    .set({ status: "expired", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.id, invitationId),
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.status, "pending"),
      lte(organizationInvitations.expiresAt, now),
    ))
    .returning({ id: organizationInvitations.id });

  if (!expired) return false;
  await writeSystemInvitationExpiryAudit(executor, { organizationId, invitationId });
  return true;
}

export async function revokePendingInvitation(
  executor: any,
  actorUserId: string,
  organizationId: string,
  invitationId: string,
  now: Date,
): Promise<"revoked" | "expired" | "not_found"> {
  const [revoked] = await executor.update(organizationInvitations)
    .set({ status: "revoked", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.id, invitationId),
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.status, "pending"),
      gt(organizationInvitations.expiresAt, now),
    ))
    .returning({ id: organizationInvitations.id });

  if (!revoked) {
    return await expireInvitation(executor, organizationId, invitationId, now)
      ? "expired"
      : "not_found";
  }
  await writeUserAuditEvent(executor, {
    actorUserId,
    organizationId,
    action: "organization_invitation_revoked",
    details: { invitationId },
  });
  return "revoked";
}

export async function acceptPendingInvitation(
  executor: any,
  userId: string,
  organizationId: string,
  invitationId: string,
  role: string,
  now: Date,
): Promise<boolean> {
  const [accepted] = await executor.update(organizationInvitations)
    .set({ status: "accepted", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.id, invitationId),
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.status, "pending"),
      gt(organizationInvitations.expiresAt, now),
    ))
    .returning({ id: organizationInvitations.id });

  if (!accepted) {
    await expireInvitation(executor, organizationId, invitationId, now);
    return false;
  }
  await writeUserAuditEvent(executor, {
    actorUserId: userId,
    organizationId,
    action: "organization_invitation_accepted",
    details: { invitationId, role },
  });
  return true;
}
