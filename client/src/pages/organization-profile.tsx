import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "wouter";
import {
  organizationProfileUpdateSchema,
  type OrganizationProfileUpdate,
} from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import OrganizationEvidencePanel from "@/components/organization-evidence-panel";
import OrganizationContributionsPanel from "@/components/organization-contributions-panel";

type Organization = {
  id: string;
  name: string;
  website: string | null;
  evidenceStatus: string;
  role: string;
};

type OrganizationProfile = {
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
  evidenceStatus: string;
  createdAt: string;
  updatedAt: string;
};

type OrganizationProfileResponse = {
  organization: OrganizationProfile;
  permissions: {
    canManageProfile: boolean;
    canManageSettings: boolean;
    canSubmitEvidence: boolean;
    canManageEvents: boolean;
    canManageContent: boolean;
  };
};

type ProfileDraft = Record<keyof OrganizationProfileUpdate, string>;

const emptyDraft: ProfileDraft = {
  name: "",
  website: "",
  description: "",
  industry: "",
  organizationType: "",
  headquartersCountry: "",
  headquartersCity: "",
  logoUrl: "",
};

const industries = [
  ["application-security", "Application security"],
  ["cloud-security", "Cloud security"],
  ["cybersecurity-services", "Cybersecurity services"],
  ["government-defense", "Government and defense"],
  ["identity-access", "Identity and access"],
  ["incident-response", "Incident response"],
  ["network-security", "Network security"],
  ["security-research", "Security research"],
  ["security-software", "Security software"],
  ["training-education", "Training and education"],
  ["other", "Other"],
];

const organizationTypes = [
  ["company", "Company"],
  ["nonprofit", "Nonprofit"],
  ["government", "Government"],
  ["educational-institution", "Educational institution"],
  ["community-group", "Community group"],
  ["other", "Other"],
];

function toDraft(profile: OrganizationProfile): ProfileDraft {
  return {
    name: profile.name,
    website: profile.website ?? "",
    description: profile.description ?? "",
    industry: profile.industry ?? "",
    organizationType: profile.organizationType ?? "",
    headquartersCountry: profile.headquartersCountry ?? "",
    headquartersCity: profile.headquartersCity ?? "",
    logoUrl: profile.logoUrl ?? "",
  };
}

function displayValue(value: string | null): string {
  return value || "Not provided";
}

export default function OrganizationProfilePage() {
  const { organizationId = "" } = useParams<{ organizationId: string }>();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [draft, setDraft] = useState<ProfileDraft>(emptyDraft);
  const [validationMessage, setValidationMessage] = useState("");
  const [saved, setSaved] = useState(false);

  const organizationsQuery = useQuery({
    queryKey: ["/api/employer/organizations"],
    queryFn: async () => {
      const response = await fetch("/api/employer/organizations", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load organizations");
      return response.json() as Promise<{ organizations: Organization[] }>;
    },
  });

  const profileQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "profile"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/profile`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error(response.status === 404
        ? "Organization not found or you do not have access."
        : "Unable to load organization profile.");
      return response.json() as Promise<OrganizationProfileResponse>;
    },
    enabled: Boolean(organizationId),
  });

  useEffect(() => {
    if (profileQuery.data) {
      setDraft(toDraft(profileQuery.data.organization));
      setValidationMessage("");
      setSaved(false);
    }
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (input: OrganizationProfileUpdate) => {
      const response = await apiRequest(
        "PATCH",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/profile`,
        input,
      );
      return response.json() as Promise<{ organization: OrganizationProfile }>;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["/api/employer/organizations", organizationId, "profile"],
      });
      await queryClient.invalidateQueries({ queryKey: ["/api/employer/organizations"] });
      setSaved(true);
      toast({ title: "Organization profile saved", description: "Evidence status is managed separately through platform review." });
    },
    onError: (error) => {
      setSaved(false);
      toast({
        title: "Profile was not saved",
        description: error instanceof Error ? error.message : "Check the details and try again.",
        variant: "destructive",
      });
    },
  });

  const publicProfileMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const response = await apiRequest(
        "PATCH",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/public-profile`,
        { enabled },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => undefined);
        throw new Error(body?.message || "Public profile setting was not saved.");
      }
      return response.json() as Promise<{ publicProfileEnabled: boolean }>;
    },
    onSuccess: async ({ publicProfileEnabled }) => {
      await queryClient.invalidateQueries({
        queryKey: ["/api/employer/organizations", organizationId, "profile"],
      });
      toast({
        title: publicProfileEnabled ? "Organization profile published" : "Organization profile made private",
        description: publicProfileEnabled
          ? "The approved public profile fields are now visible."
          : "The public organization page is no longer available.",
      });
    },
    onError: (error) => toast({
      title: "Public profile setting failed",
      description: error instanceof Error ? error.message : "Try again.",
      variant: "destructive",
    }),
  });

  const organizations = organizationsQuery.data?.organizations ?? [];
  const canManageProfile = profileQuery.data?.permissions.canManageProfile === true;
  const canManageSettings = profileQuery.data?.permissions.canManageSettings === true;
  const canSubmitEvidence = profileQuery.data?.permissions.canSubmitEvidence === true;
  const canManageEvents = profileQuery.data?.permissions.canManageEvents === true;
  const canManageContent = profileQuery.data?.permissions.canManageContent === true;
  const setField = (key: keyof ProfileDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const parsed = organizationProfileUpdateSchema.safeParse(draft);
    if (!parsed.success) {
      setValidationMessage(parsed.error.issues[0]?.message ?? "Check the organization profile fields.");
      return;
    }
    setValidationMessage("");
    saveMutation.mutate(parsed.data);
  }

  if (organizationsQuery.isLoading || profileQuery.isLoading) {
    return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Loading organization profile…</main>;
  }
  if (organizationsQuery.isError || profileQuery.isError || !profileQuery.data) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12">
        <p role="alert">{profileQuery.error instanceof Error
          ? profileQuery.error.message
          : "Organization profile could not be loaded."}</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => {
            void organizationsQuery.refetch();
            void profileQuery.refetch();
          }}>Try again</Button>
          <Button variant="outline" asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button>
        </div>
      </main>
    );
  }

  const profile = profileQuery.data.organization;
  const currentOrganization = organizations.find((organization) => organization.id === organizationId);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-gutter py-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-primary">Employer workspace</p>
        <h1 className="text-3xl font-semibold">Organization profile</h1>
        <p className="text-muted-foreground">Maintain accurate organization details. Profile editing does not verify an organization.</p>
      </header>

      {organizations.length > 1 && (
        <div className="max-w-xl space-y-2">
          <Label htmlFor="organization-selector">Organization</Label>
          <select
            id="organization-selector"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={organizationId}
            onChange={(event) => setLocation(`/employer/organizations/${encodeURIComponent(event.target.value)}/profile`)}
          >
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>{organization.name} · {organization.role}</option>
            ))}
          </select>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{profile.name}</CardTitle>
          <CardDescription>
            Verification status: {profile.evidenceStatus}. Organization evidence review is separate from profile editing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!canManageProfile ? (
            <div className="space-y-4" role="status">
              <p className="text-sm text-muted-foreground">You can view this organization profile, but only an owner or administrator can edit it.</p>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt className="font-medium">Website</dt><dd className="break-words text-muted-foreground">{displayValue(profile.website)}</dd></div>
                <div><dt className="font-medium">Industry / domain</dt><dd className="text-muted-foreground">{displayValue(profile.industry)}</dd></div>
                <div><dt className="font-medium">Organization type</dt><dd className="text-muted-foreground">{displayValue(profile.organizationType)}</dd></div>
                <div><dt className="font-medium">Headquarters</dt><dd className="text-muted-foreground">{[profile.headquartersCity, profile.headquartersCountry].filter(Boolean).join(", ") || "Not provided"}</dd></div>
                <div className="sm:col-span-2"><dt className="font-medium">Overview</dt><dd className="whitespace-pre-wrap text-muted-foreground">{displayValue(profile.description)}</dd></div>
                <div className="sm:col-span-2"><dt className="font-medium">Logo URL</dt><dd className="break-words text-muted-foreground">{displayValue(profile.logoUrl)}</dd></div>
              </dl>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={submit} noValidate>
              {currentOrganization && <p className="text-sm text-muted-foreground">You have permission to edit this organization profile.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="organization-name">Organization name</Label>
                  <Input id="organization-name" value={draft.name} onChange={(event) => setField("name", event.target.value)} minLength={2} maxLength={160} required />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="organization-website">Website (optional, HTTPS)</Label>
                  <Input id="organization-website" type="url" value={draft.website} onChange={(event) => setField("website", event.target.value)} maxLength={2048} placeholder="https://example.org" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization-industry">Primary cybersecurity domain</Label>
                  <select id="organization-industry" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.industry} onChange={(event) => setField("industry", event.target.value)}>
                    <option value="">Not specified</option>
                    {industries.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization-type">Organization type</Label>
                  <select id="organization-type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.organizationType} onChange={(event) => setField("organizationType", event.target.value)}>
                    <option value="">Not specified</option>
                    {organizationTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="headquarters-city">Headquarters city (optional)</Label>
                  <Input id="headquarters-city" value={draft.headquartersCity} onChange={(event) => setField("headquartersCity", event.target.value)} maxLength={120} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="headquarters-country">Headquarters country (optional)</Label>
                  <Input id="headquarters-country" value={draft.headquartersCountry} onChange={(event) => setField("headquartersCountry", event.target.value)} maxLength={100} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="organization-description">Organization overview (optional)</Label>
                  <Textarea id="organization-description" value={draft.description} onChange={(event) => setField("description", event.target.value)} maxLength={2000} rows={5} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="organization-logo">Logo URL (optional, HTTPS)</Label>
                  <Input id="organization-logo" type="url" value={draft.logoUrl} onChange={(event) => setField("logoUrl", event.target.value)} maxLength={2048} placeholder="https://example.org/logo.png" />
                </div>
              </div>
              {validationMessage && <p role="alert" className="text-sm text-destructive">{validationMessage}</p>}
              {saved && <p role="status" className="text-sm text-primary">Organization profile saved.</p>}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving…" : "Save profile"}</Button>
                <Button type="button" variant="outline" asChild><Link href="/employer/dashboard">Back to employer workspace</Link></Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Public organization page</CardTitle>
          <CardDescription>
            Publishing explicitly makes the organization name, website, overview, industry, type, headquarters, evidence status, and publicly available opportunities visible to anyone. Membership, invitations, audit data, candidate applications, internal notes, and logo URLs are never included.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p role="status">
            Public page: {profile.publicProfileEnabled ? "Published" : "Private"}
          </p>
          {canManageSettings && (
            <Button
              type="button"
              variant={profile.publicProfileEnabled ? "outline" : "default"}
              disabled={publicProfileMutation.isPending}
              onClick={() => publicProfileMutation.mutate(!profile.publicProfileEnabled)}
            >
              {publicProfileMutation.isPending
                ? "Saving…"
                : profile.publicProfileEnabled
                  ? "Make profile private"
                  : "Publish public profile"}
            </Button>
          )}
          {profile.publicProfileEnabled && (
            <Button type="button" variant="link" asChild>
              <Link href={`/organizations/${encodeURIComponent(organizationId)}`}>View public page</Link>
            </Button>
          )}
          {!canManageSettings && (
            <p className="text-sm text-muted-foreground">
              Only an owner or administrator can change public visibility.
            </p>
          )}
        </CardContent>
      </Card>

      {(canManageEvents || canManageContent) && (
        <OrganizationContributionsPanel
          organizationId={organizationId}
          canManageEvents={canManageEvents}
          canManageContent={canManageContent}
        />
      )}

      {canSubmitEvidence && <OrganizationEvidencePanel organizationId={organizationId} />}
    </main>
  );
}
