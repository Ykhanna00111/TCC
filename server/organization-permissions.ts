import {
  organizations,
  organizationMemberships,
} from "@shared/schema";
import { and, eq } from "drizzle-orm";

export const ORGANIZATION_PERMISSIONS = [
  "organization.profile.manage",
  "organization.members.manage",
  "organization.settings.manage",
  "organization.opportunities.manage",
  "organization.applications.read",
  "organization.applications.manage",
  "organization.events.manage",
  "organization.content.manage",
  "organization.evidence.submit",
  "organization.ownership.transfer",
] as const;

export type OrganizationPermission = typeof ORGANIZATION_PERMISSIONS[number];
export type OrganizationRole =
  | "owner"
  | "administrator"
  | "recruiter"
  | "event_manager"
  | "content_manager"
  | "member"
  | "employer";

export const ORGANIZATION_WORKSPACE_MANAGEMENT_PERMISSIONS = [
  "organization.profile.manage",
  "organization.members.manage",
  "organization.opportunities.manage",
  "organization.events.manage",
  "organization.content.manage",
] as const satisfies readonly OrganizationPermission[];

const recruitmentPermissions: readonly OrganizationPermission[] = [
  "organization.opportunities.manage",
  "organization.applications.read",
  "organization.applications.manage",
];

const administratorPermissions: readonly OrganizationPermission[] = ORGANIZATION_PERMISSIONS.filter(
  (permission) => permission !== "organization.ownership.transfer",
);

const rolePermissions: Readonly<Record<OrganizationRole, readonly OrganizationPermission[]>> = {
  owner: ORGANIZATION_PERMISSIONS,
  administrator: administratorPermissions,
  recruiter: recruitmentPermissions,
  event_manager: ["organization.events.manage"],
  content_manager: ["organization.content.manage"],
  member: [],
  employer: recruitmentPermissions,
};

export const ORGANIZATION_ROLES = Object.keys(rolePermissions) as OrganizationRole[];

export function rolesWithAnyOrganizationPermission(
  permissions: readonly OrganizationPermission[],
): OrganizationRole[] {
  return (Object.keys(rolePermissions) as OrganizationRole[])
    .filter((role) => permissions.some((permission) => rolePermissions[role].includes(permission)));
}

export const ORGANIZATION_WORKSPACE_ROLES = rolesWithAnyOrganizationPermission(
  ORGANIZATION_WORKSPACE_MANAGEMENT_PERMISSIONS,
);

const assignableRoles = [
  "administrator",
  "recruiter",
  "event_manager",
  "content_manager",
  "member",
  "employer",
] as const;

export type AssignableOrganizationRole = typeof assignableRoles[number];

function isOrganizationRole(role: string): role is OrganizationRole {
  return Object.hasOwn(rolePermissions, role);
}

export interface OrganizationMembershipAccess {
  role: unknown;
  status: unknown;
}

export function hasOrganizationPermission(
  membership: OrganizationMembershipAccess | undefined,
  permission: OrganizationPermission,
): boolean {
  if (!membership || membership.status !== "active" || typeof membership.role !== "string") {
    return false;
  }
  if (!isOrganizationRole(membership.role)) return false;
  return rolePermissions[membership.role].includes(permission);
}

export function hasAnyOrganizationPermission(
  membership: OrganizationMembershipAccess | undefined,
): boolean {
  return ORGANIZATION_PERMISSIONS.some((permission) =>
    hasOrganizationPermission(membership, permission),
  );
}

export function organizationPermissionProjection(
  membership: OrganizationMembershipAccess | undefined,
) {
  return {
    canManageProfile: hasOrganizationPermission(membership, "organization.profile.manage"),
    canManageMembers: hasOrganizationPermission(membership, "organization.members.manage"),
    canManageOpportunities: hasOrganizationPermission(membership, "organization.opportunities.manage"),
    canManageEvents: hasOrganizationPermission(membership, "organization.events.manage"),
    canManageContent: hasOrganizationPermission(membership, "organization.content.manage"),
  };
}

export function hasActiveOrganizationMembership(
  membership: OrganizationMembershipAccess | undefined,
): membership is OrganizationMembershipAccess & { role: OrganizationRole; status: "active" } {
  return Boolean(
    membership &&
      membership.status === "active" &&
      typeof membership.role === "string" &&
      isOrganizationRole(membership.role),
  );
}

export function rolesWithOrganizationPermission(
  permission: OrganizationPermission,
): OrganizationRole[] {
  return (Object.keys(rolePermissions) as OrganizationRole[])
    .filter((role) => rolePermissions[role].includes(permission));
}

export function canAssignOrganizationRole(
  actor: OrganizationMembershipAccess | undefined,
  role: string,
): role is AssignableOrganizationRole {
  if (
    !hasActiveOrganizationMembership(actor) ||
    !hasOrganizationPermission(actor, "organization.members.manage")
  ) return false;
  if (!assignableRoles.includes(role as AssignableOrganizationRole)) return false;
  if (actor.role === "owner") return true;
  return actor.role === "administrator" &&
    ["recruiter", "event_manager", "content_manager", "member", "employer"].includes(role);
}

export function canManageOrganizationMember(
  actor: OrganizationMembershipAccess | undefined,
  target: OrganizationMembershipAccess | undefined,
  actorUserId: string,
  targetUserId: string,
): boolean {
  if (
    actorUserId === targetUserId ||
    !hasActiveOrganizationMembership(actor) ||
    !hasOrganizationPermission(actor, "organization.members.manage") ||
    !hasActiveOrganizationMembership(target)
  ) {
    return false;
  }
  if (actor.role === "owner") return true;
  return actor.role === "administrator" &&
    target.role !== "owner" &&
    target.role !== "administrator";
}

export function canTransferOrganizationOwnership(
  actor: OrganizationMembershipAccess | undefined,
  target: OrganizationMembershipAccess | undefined,
  actorUserId: string,
  targetUserId: string,
): boolean {
  return actorUserId !== targetUserId &&
    hasActiveOrganizationMembership(actor) &&
    hasOrganizationPermission(actor, "organization.ownership.transfer") &&
    hasActiveOrganizationMembership(target);
}

export async function resolveOrganizationPermission(
  executor: any,
  userId: unknown,
  organizationId: unknown,
  permission: OrganizationPermission,
): Promise<{ allowed: boolean; organizationExists: boolean }> {
  if (
    typeof userId !== "string" ||
    !userId.trim() ||
    typeof organizationId !== "string" ||
    !organizationId.trim()
  ) {
    return { allowed: false, organizationExists: false };
  }

  const [organization] = await executor
    .select({
      id: organizations.id,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
    })
    .from(organizations)
    .leftJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.organizationId, organizations.id),
        eq(organizationMemberships.userId, userId),
      ),
    )
    .where(eq(organizations.id, organizationId))
    .limit(1);

  return {
    allowed: hasOrganizationPermission(organization, permission),
    organizationExists: Boolean(organization),
  };
}
