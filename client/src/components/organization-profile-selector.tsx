import React from "react";
import { Label } from "@/components/ui/label";
import type { OrganizationWorkspacePermissions } from "@/lib/organization-workspace-navigation";

export type OrganizationProfileWorkspace = {
  id: string;
  name: string;
  website: string | null;
  evidenceStatus: string;
  permissions: OrganizationWorkspacePermissions;
};

type OrganizationProfileSelectorProps = {
  organizations: OrganizationProfileWorkspace[];
  organizationId: string;
  onOrganizationChange: (organizationId: string) => void;
};

export default function OrganizationProfileSelector({
  organizations,
  organizationId,
  onOrganizationChange,
}: OrganizationProfileSelectorProps) {
  if (organizations.length <= 1) return null;

  return (
    <div className="max-w-xl space-y-2">
      <Label htmlFor="organization-selector">Organization</Label>
      <select
        id="organization-selector"
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        value={organizationId}
        onChange={(event) => onOrganizationChange(event.target.value)}
      >
        {organizations.map((organization) => (
          <option key={organization.id} value={organization.id}>{organization.name}</option>
        ))}
      </select>
    </div>
  );
}
