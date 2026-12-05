import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type OrganizationMember = {
  membershipId: number;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string;
  status: string;
  createdAt: string | null;
};

type OrganizationInvitation = {
  id: string;
  email: string;
  role: string;
  status: "pending" | "accepted" | "declined" | "expired" | "revoked" | "superseded";
  expiresAt: string;
  createdAt: string;
};

type ProfileAccess = {
  organization: { id: string; name: string };
  permissions: {
    canManageMembers: boolean;
    canTransferOwnership: boolean;
  };
};

type MutationOperation = (input: Record<string, unknown>) => Promise<Response>;
type ToastNotifier = ReturnType<typeof useToast>["toast"];
type QueryClient = ReturnType<typeof useQueryClient>;

const memberRoles = [
  ["administrator", "Administrator"],
  ["recruiter", "Recruiter"],
  ["event_manager", "Event manager"],
  ["content_manager", "Content manager"],
  ["member", "Member"],
  ["employer", "Legacy employer"],
];

function memberLabel(member: OrganizationMember): string {
  const name = [member.firstName, member.lastName].filter(Boolean).join(" ").trim();
  return name || member.username || "Organization member";
}

function useOrganizationMutation(
  queryClient: QueryClient,
  organizationId: string,
  toast: ToastNotifier,
  operation: MutationOperation,
  success: string,
) {
  return useMutation({
    mutationFn: async (input: Record<string, unknown>) => {
      const response = await operation(input);
      if (!response.ok) {
        const body = await response.json().catch(() => undefined);
        throw new Error(body?.message || "The organization change was not saved.");
      }
      return response.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["/api/employer/organizations", organizationId] });
      toast({ title: success });
    },
    onError: (error) => toast({
      title: "Organization change failed",
      description: error instanceof Error ? error.message : "Try again.",
      variant: "destructive",
    }),
  });
}

export default function OrganizationMembersPage() {
  const { organizationId = "" } = useParams<{ organizationId: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("recruiter");
  const [targetOwnerId, setTargetOwnerId] = useState("");

  const profileQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "profile"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/profile`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Organization not found or you do not have access.");
      return response.json() as Promise<ProfileAccess>;
    },
    enabled: Boolean(organizationId),
  });
  const canManageMembers = profileQuery.data?.permissions.canManageMembers === true;
  const membersQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "members"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/members`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unable to load organization members.");
      return response.json() as Promise<{ members: OrganizationMember[]; hasMore: boolean }>;
    },
    enabled: canManageMembers,
  });
  const invitationsQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "invitations"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/invitations`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unable to load organization invitations.");
      return response.json() as Promise<{ invitations: OrganizationInvitation[]; hasMore: boolean }>;
    },
    enabled: canManageMembers,
  });

  const roleMutation = useOrganizationMutation(
    queryClient,
    organizationId,
    toast,
    ({ membershipId, role: nextRole }) => apiRequest(
      "PATCH",
      `/api/employer/organizations/${encodeURIComponent(organizationId)}/members/${membershipId}`,
      { role: nextRole },
    ),
    "Member role updated",
  );
  const revokeMutation = useOrganizationMutation(
    queryClient,
    organizationId,
    toast,
    ({ membershipId }) => apiRequest(
      "DELETE",
      `/api/employer/organizations/${encodeURIComponent(organizationId)}/members/${membershipId}`,
      {},
    ),
    "Organization membership revoked",
  );
  const invitationMutation = useOrganizationMutation(
    queryClient,
    organizationId,
    toast,
    ({ email: inviteEmail, role: inviteRole }) => apiRequest(
      "POST",
      `/api/employer/organizations/${encodeURIComponent(organizationId)}/invitations`,
      { email: inviteEmail, role: inviteRole },
    ),
    "Invitation sent",
  );
  const invitationActionMutation = useOrganizationMutation(
    queryClient,
    organizationId,
    toast,
    ({ invitationId, action }) => action === "reissue"
      ? apiRequest(
        "POST",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/invitations/${invitationId}/reissue`,
        {},
      )
      : apiRequest(
        "DELETE",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/invitations/${invitationId}`,
        {},
      ),
    "Invitation updated",
  );
  const transferMutation = useOrganizationMutation(
      queryClient,
      organizationId,
      toast,
    ({ targetUserId }) => apiRequest(
      "POST",
      `/api/employer/organizations/${encodeURIComponent(organizationId)}/ownership-transfer`,
      { targetUserId },
    ),
    "Ownership transferred; your role is now administrator",
  );

  const members = membersQuery.data?.members ?? [];
  const activeTransferTargets = useMemo(
    () => members.filter((member) => member.status === "active" && member.userId !== user?.id),
    [members, user?.id],
  );

  if (profileQuery.isLoading) {
    return <main className="mx-auto max-w-5xl px-gutter py-12" role="status">Loading organization access…</main>;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <main className="mx-auto max-w-5xl space-y-4 px-gutter py-12"><p role="alert">{profileQuery.error instanceof Error ? profileQuery.error.message : "Organization not found or you do not have access."}</p><Button variant="outline" asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button></main>;
  }

  const organization = profileQuery.data.organization;
  const canTransferOwnership = profileQuery.data.permissions.canTransferOwnership;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-gutter py-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-primary">Organization workspace</p>
        <h1 className="text-3xl font-semibold">Members and invitations</h1>
        <p className="text-muted-foreground">{organization.name} · Manage membership and role access.</p>
      </header>

      {!canManageMembers ? (
        <Card><CardContent className="p-6"><p role="status">You can access this organization profile, but only owners and administrators can manage membership.</p></CardContent></Card>
      ) : (
        <>
          {membersQuery.isLoading && <p role="status">Loading members…</p>}
          {membersQuery.isError && <p role="alert">{membersQuery.error instanceof Error ? membersQuery.error.message : "Unable to load members."}</p>}
          {membersQuery.data && (
            <Card>
              <CardHeader><CardTitle>Current members</CardTitle><CardDescription>Role changes and revocations are checked again by the server.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {members.map((member) => {
                  const isSelf = member.userId === user?.id;
                  const canManageRow = !isSelf && member.status === "active" &&
                    (canTransferOwnership || !["owner", "administrator"].includes(member.role));
                  return (
                    <div key={member.membershipId} className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium">{memberLabel(member)}{isSelf ? " (you)" : ""}</p>
                        <p className="text-sm text-muted-foreground">{member.role.replaceAll("_", " ")} · {member.status}</p>
                      </div>
                      {canManageRow && (
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="space-y-1">
                            <Label htmlFor={`role-${member.membershipId}`}>Role</Label>
                            <select
                              id={`role-${member.membershipId}`}
                              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                              value={member.role}
                              disabled={roleMutation.isPending}
                              onChange={(event) => roleMutation.mutate({ membershipId: member.membershipId, role: event.target.value })}
                            >
                              {!memberRoles.some(([value]) => value === member.role) && (
                                <option value={member.role} disabled>{member.role.replaceAll("_", " ")}</option>
                              )}
                              {memberRoles
                                .filter(([value]) => canTransferOwnership || value !== "administrator")
                                .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                          </div>
                          <Button
                            variant="destructive"
                            disabled={revokeMutation.isPending}
                            onClick={() => revokeMutation.mutate({ membershipId: member.membershipId })}
                          >Revoke</Button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {membersQuery.data.hasMore && <p className="text-sm text-muted-foreground">Showing the first 100 memberships.</p>}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Invite a member</CardTitle><CardDescription>Invitation links are sent by email, expire after seven days, and are single-use.</CardDescription></CardHeader>
            <CardContent>
              <form className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={(event) => {
                event.preventDefault();
                invitationMutation.mutate({ email, role });
              }}>
                <div className="space-y-2">
                  <Label htmlFor="invite-email">Email address</Label>
                  <Input id="invite-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="invite-role">Organization role</Label>
                  <select id="invite-role" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={(event) => setRole(event.target.value)}>
                    {memberRoles.filter(([value]) => canTransferOwnership || value !== "administrator")
                      .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <Button type="submit" disabled={invitationMutation.isPending}>{invitationMutation.isPending ? "Sending…" : "Send invitation"}</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Recent invitations</CardTitle><CardDescription>Only the invited email account can accept an invitation.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {invitationsQuery.isLoading && <p role="status">Loading invitations…</p>}
              {invitationsQuery.isError && <p role="alert">{invitationsQuery.error instanceof Error ? invitationsQuery.error.message : "Unable to load invitations."}</p>}
              {invitationsQuery.data?.invitations.length === 0 && <p className="text-sm text-muted-foreground">No invitations found.</p>}
              {invitationsQuery.data?.hasMore && <p className="text-sm text-muted-foreground">Showing the 100 most recent invitations.</p>}
              {invitationsQuery.data?.invitations.map((invitation) => {
                const canManageInvitation = canTransferOwnership || invitation.role !== "administrator";
                return (
                  <div key={invitation.id} className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">{invitation.email}</p>
                      <p className="text-sm text-muted-foreground">{invitation.role.replaceAll("_", " ")} · {invitation.status} · expires {new Date(invitation.expiresAt).toLocaleDateString()}</p>
                    </div>
                    {invitation.status === "pending" && canManageInvitation && (
                      <div className="flex gap-2">
                        <Button variant="outline" disabled={invitationActionMutation.isPending} onClick={() => invitationActionMutation.mutate({ invitationId: invitation.id, action: "reissue" })}>Reissue</Button>
                        <Button variant="destructive" disabled={invitationActionMutation.isPending} onClick={() => invitationActionMutation.mutate({ invitationId: invitation.id, action: "revoke" })}>Revoke</Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {canTransferOwnership && (
            <Card>
              <CardHeader><CardTitle>Transfer ownership</CardTitle><CardDescription>This will make the selected active member the owner and change your role to administrator.</CardDescription></CardHeader>
              <CardContent>
                <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
                  event.preventDefault();
                  if (targetOwnerId) transferMutation.mutate({ targetUserId: targetOwnerId });
                }}>
                  <div className="min-w-0 flex-1 space-y-2">
                    <Label htmlFor="ownership-target">New owner</Label>
                    <select id="ownership-target" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" required value={targetOwnerId} onChange={(event) => setTargetOwnerId(event.target.value)}>
                      <option value="">Select an active member</option>
                      {activeTransferTargets.map((member) => <option key={member.userId} value={member.userId}>{memberLabel(member)} · {member.role.replaceAll("_", " ")}</option>)}
                    </select>
                  </div>
                  <Button type="submit" variant="destructive" disabled={!targetOwnerId || transferMutation.isPending}>Transfer ownership</Button>
                </form>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </main>
  );
}
