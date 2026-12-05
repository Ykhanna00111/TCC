import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type Organization = {
  id: string;
  name: string;
  website: string | null;
  evidenceStatus: string;
  role: string;
  permissions: {
    canManageProfile: boolean;
    canManageMembers: boolean;
    canManageOpportunities: boolean;
  };
};
type Opportunity = { id: number; organizationId: string; title: string; publicationStatus: string; moderationStatus: string; isActive: boolean };
const nextLifecycle: Record<string, Array<{ status: string; label: string }>> = {
  draft: [{ status: "published", label: "Publish" }, { status: "archived", label: "Archive" }],
  published: [{ status: "paused", label: "Pause" }, { status: "closed", label: "Close" }, { status: "archived", label: "Archive" }],
  paused: [{ status: "published", label: "Resume" }, { status: "closed", label: "Close" }, { status: "archived", label: "Archive" }],
  closed: [{ status: "archived", label: "Archive" }],
  archived: [],
};

export default function EmployerDashboardPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [organizationName, setOrganizationName] = useState("");
  const [website, setWebsite] = useState("");
  const organizationsQuery = useQuery({
    queryKey: ["/api/employer/organizations"],
    queryFn: async () => {
      const response = await fetch("/api/employer/organizations", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load organizations");
      return response.json() as Promise<{ organizations: Organization[] }>;
    },
  });
  const opportunitiesQuery = useQuery({
    queryKey: ["/api/employer/opportunities"],
    queryFn: async () => {
      const response = await fetch("/api/employer/opportunities", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load opportunities");
      return response.json() as Promise<{ opportunities: Opportunity[] }>;
    },
  });
  const createOrgMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/employer/organizations", {
        name: organizationName.trim(),
        ...(website.trim() ? { website: website.trim() } : {}),
      });
      return response.json();
    },
    onSuccess: () => {
      setOrganizationName("");
      setWebsite("");
      void queryClient.invalidateQueries({ queryKey: ["/api/employer/organizations"] });
      toast({ title: "Organization workspace created", description: "Organization evidence remains unverified until separately reviewed." });
    },
    onError: (error) => toast({ title: "Organization was not created", description: error instanceof Error ? error.message : "Check the details and retry.", variant: "destructive" }),
  });
  const transitionMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => apiRequest("POST", `/api/employer/opportunities/${id}/transition`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["/api/employer/opportunities"] });
      void queryClient.invalidateQueries({ queryKey: ["/api/opportunities"] });
      toast({ title: "Opportunity lifecycle updated" });
    },
    onError: (error) => toast({ title: "Status was not changed", description: error instanceof Error ? error.message : "The transition may no longer be valid.", variant: "destructive" }),
  });

  if (organizationsQuery.isLoading || opportunitiesQuery.isLoading) return <main className="mx-auto max-w-5xl px-gutter py-12" role="status">Loading employer workspace…</main>;
  if (organizationsQuery.isError || opportunitiesQuery.isError) return <main className="mx-auto max-w-5xl space-y-4 px-gutter py-12"><p role="alert">The employer workspace could not be loaded.</p><Button variant="outline" onClick={() => { void organizationsQuery.refetch(); void opportunitiesQuery.refetch(); }}>Try again</Button></main>;
  const organizations = organizationsQuery.data?.organizations ?? [];
  const opportunities = opportunitiesQuery.data?.opportunities ?? [];
  const canManageOpportunities = organizations.some((organization) =>
    organization.permissions.canManageOpportunities,
  );

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-gutter py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-primary">Employer workspace</p><h1 className="mt-2 text-3xl font-semibold">Opportunities and applications</h1><p className="mt-2 text-muted-foreground">Manage vacancies and review candidate information shared for each application.</p></div>
        {canManageOpportunities && <Button asChild><Link href="/employer/opportunities/new">Create opportunity</Link></Button>}
      </header>

      {organizations.length === 0 ? (
        <Card>
          <CardHeader><CardTitle><h2>Create your organization workspace</h2></CardTitle><CardDescription>Creating a workspace does not verify the organization or its identity. Do not list an organization unless you are authorized to represent it.</CardDescription></CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); createOrgMutation.mutate(); }}>
              <div className="space-y-2"><Label htmlFor="organization-name">Organization name</Label><Input id="organization-name" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} minLength={2} maxLength={160} required /></div>
              <div className="space-y-2"><Label htmlFor="organization-website">Website (optional, HTTPS)</Label><Input id="organization-website" type="url" placeholder="https://example.org" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
              <div className="sm:col-span-2"><Button disabled={createOrgMutation.isPending || organizationName.trim().length < 2}>{createOrgMutation.isPending ? "Creating…" : "Create organization workspace"}</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <section className="space-y-4" aria-labelledby="organizations-heading">
          <div><h2 id="organizations-heading" className="text-xl font-semibold">Your organizations</h2><p className="text-sm text-muted-foreground">Evidence status reflects platform review, not profile editing or opportunity publication.</p></div>
          <ul className="grid gap-3 md:grid-cols-2">
            {organizations.map((organization) => (
              <li key={organization.id}>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">{organization.name}</p>
                      <p className="text-sm text-muted-foreground">
                        Evidence: {organization.evidenceStatus.replaceAll("_", " ")} · {organization.role}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {organization.permissions.canManageProfile && <Button size="sm" variant="outline" asChild><Link href={`/employer/organizations/${encodeURIComponent(organization.id)}/profile`}>Manage profile and evidence</Link></Button>}
                      {organization.permissions.canManageMembers && <Button size="sm" variant="outline" asChild><Link href={`/employer/organizations/${encodeURIComponent(organization.id)}/members`}>Manage members</Link></Button>}
                      {organization.permissions.canManageOpportunities && <Button size="sm" variant="outline" asChild><Link href={`/employer/opportunities/new?organizationId=${encodeURIComponent(organization.id)}`}>Create opportunity</Link></Button>}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canManageOpportunities ? <section className="space-y-4" aria-labelledby="opportunities-heading">
        <div><h2 id="opportunities-heading" className="text-xl font-semibold">Your opportunities</h2><p className="text-sm text-muted-foreground">Publishing begins platform moderation; only approved, published, active roles appear publicly.</p></div>
        {opportunities.length === 0 ? <Card><CardContent className="py-8 text-muted-foreground">No opportunities have been created in your authorized organization workspaces.</CardContent></Card> : (
          <ul className="space-y-3">{opportunities.map((opportunity) => <li key={opportunity.id}>
            <Card><CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div><h3 className="font-semibold">{opportunity.title}</h3><p className="mt-1 text-sm text-muted-foreground">Lifecycle: {opportunity.publicationStatus} · Review: {opportunity.moderationStatus}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" asChild><Link href={`/employer/opportunities/${opportunity.id}/edit`}>Edit</Link></Button>
                <Button size="sm" variant="outline" asChild><Link href={`/employer/opportunities/${opportunity.id}/applications`}>Applications</Link></Button>
                {(nextLifecycle[opportunity.publicationStatus] ?? []).map(({ status, label }) => <Button key={status} size="sm" variant={status === "closed" || status === "archived" ? "destructive" : "default"} disabled={transitionMutation.isPending} onClick={() => transitionMutation.mutate({ id: opportunity.id, status })}>{label}</Button>)}
              </div>
            </CardContent></Card>
          </li>)}</ul>
        )}
      </section> : organizations.length > 0 && (
        <p className="text-sm text-muted-foreground">Your organization memberships do not include recruitment permissions.</p>
      )}
    </main>
  );
}
