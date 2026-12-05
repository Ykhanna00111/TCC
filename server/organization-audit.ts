import { opportunityAuditEvents } from "@shared/schema";

interface UserAuditEvent {
  actorUserId: string;
  organizationId?: string | null;
  jobId?: number | null;
  applicationId?: number | null;
  action: string;
  details?: Record<string, unknown>;
}

export async function writeUserAuditEvent(executor: any, input: UserAuditEvent) {
  await executor.insert(opportunityAuditEvents).values({
    actorType: "user",
    actorUserId: input.actorUserId,
    organizationId: input.organizationId ?? null,
    jobId: input.jobId ?? null,
    applicationId: input.applicationId ?? null,
    action: input.action,
    details: input.details ?? {},
  });
}

export async function writeSystemInvitationExpiryAudit(
  executor: any,
  input: { organizationId: string; invitationId: string },
) {
  await executor.insert(opportunityAuditEvents).values({
    actorType: "system",
    actorUserId: null,
    organizationId: input.organizationId,
    jobId: null,
    applicationId: null,
    action: "organization_invitation_expired",
    details: { invitationId: input.invitationId },
  });
}
