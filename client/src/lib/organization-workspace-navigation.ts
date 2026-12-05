export type OrganizationWorkspacePermissions = {
  canManageProfile: boolean;
  canManageMembers: boolean;
  canManageOpportunities: boolean;
  canManageEvents: boolean;
  canManageContent: boolean;
};

export type OrganizationWorkspaceSummary = {
  id: string;
  permissions: OrganizationWorkspacePermissions;
};

export type OrganizationWorkspaceAction = {
  key: "profile" | "members" | "opportunities" | "events" | "content";
  label: string;
  href: string;
};

export type OrganizationContributionAccess = {
  events: boolean;
  content: boolean;
};

export function organizationContributionAccess(
  canManageEvents: boolean,
  canManageContent: boolean,
): OrganizationContributionAccess {
  return {
    events: canManageEvents === true,
    content: canManageContent === true,
  };
}

export function organizationContributionDestinations(organizationId: string) {
  const encodedOrganizationId = encodeURIComponent(organizationId);
  return {
    createEvent: `/create-event?organizationId=${encodedOrganizationId}`,
    editEvent: (eventId: number) =>
      `/create-event?organizationId=${encodedOrganizationId}&eventId=${eventId}`,
    createContent: `/create-content?organizationId=${encodedOrganizationId}`,
    editContent: (contentId: number) =>
      `/create-content?organizationId=${encodedOrganizationId}&contentId=${contentId}`,
  };
}

export function organizationWorkspaceActions(
  organization: OrganizationWorkspaceSummary,
): OrganizationWorkspaceAction[] {
  const profileUrl = `/employer/organizations/${encodeURIComponent(organization.id)}/profile`;
  const { permissions } = organization;
  return [
    ...(permissions.canManageProfile
      ? [{ key: "profile" as const, label: "Manage profile and evidence", href: profileUrl }]
      : []),
    ...(permissions.canManageMembers
      ? [{
        key: "members" as const,
        label: "Manage members",
        href: `/employer/organizations/${encodeURIComponent(organization.id)}/members`,
      }]
      : []),
    ...(permissions.canManageOpportunities
      ? [{
        key: "opportunities" as const,
        label: "Create opportunity",
        href: `/employer/opportunities/new?organizationId=${encodeURIComponent(organization.id)}`,
      }]
      : []),
    ...(permissions.canManageEvents
      ? [{ key: "events" as const, label: "Manage events", href: profileUrl }]
      : []),
    ...(permissions.canManageContent
      ? [{ key: "content" as const, label: "Manage content", href: profileUrl }]
      : []),
  ];
}

export function hasOrganizationWorkspacePermission(
  organizations: OrganizationWorkspaceSummary[],
  organizationId: string,
  permission: "canManageEvents" | "canManageContent",
): boolean {
  return organizations.some((organization) =>
    organization.id === organizationId && organization.permissions[permission],
  );
}
