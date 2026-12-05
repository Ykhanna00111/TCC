import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PublicOpportunity = {
  id: number;
  title: string;
  organization: string;
  description: string;
  location: string;
  employmentType: string;
  workplaceArrangement: string;
  experienceLevel: string;
  applicationDeadline: string | null;
  publishedAt: string | null;
  organizationEvidence: string;
};

type PublicOrganizationProfile = {
  organization: {
    id: string;
    name: string;
    website: string | null;
    description: string | null;
    industry: string | null;
    organizationType: string | null;
    headquartersCountry: string | null;
    headquartersCity: string | null;
    evidenceStatus: string;
  };
  opportunities: PublicOpportunity[];
};

function evidenceLabel(status: string): string {
  switch (status) {
    case "unverified":
      return "Unverified";
    case "submitted":
      return "Evidence submitted";
    case "under_review":
      return "Under review";
    case "more_information_requested":
      return "More information requested";
    case "verified":
      return "Verified";
    case "rejected":
      return "Rejected";
    case "expired":
      return "Requires revalidation";
    default:
      return "Status unavailable";
  }
}

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
}

export default function OrganizationPublicProfilePage() {
  const { organizationId = "" } = useParams<{ organizationId: string }>();
  const profileQuery = useQuery({
    queryKey: ["/api/organizations", organizationId],
    queryFn: async () => {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}`);
      if (response.status === 404) throw new Error("This organization profile is not available.");
      if (!response.ok) throw new Error("Unable to load this organization profile.");
      return response.json() as Promise<PublicOrganizationProfile>;
    },
    enabled: Boolean(organizationId),
  });

  if (profileQuery.isLoading) {
    return <main className="mx-auto max-w-5xl px-gutter py-12" role="status">Loading organization profile…</main>;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return (
      <main className="mx-auto max-w-5xl space-y-4 px-gutter py-12">
        <h1 className="text-2xl font-semibold">Organization profile unavailable</h1>
        <p role="alert" className="text-muted-foreground">
          {profileQuery.error instanceof Error
            ? profileQuery.error.message
            : "Unable to load this organization profile."}
        </p>
        <Button variant="outline" onClick={() => void profileQuery.refetch()}>Try again</Button>
      </main>
    );
  }

  const { organization, opportunities } = profileQuery.data;
  const headquarters = [organization.headquartersCity, organization.headquartersCountry]
    .filter((value): value is string => Boolean(value))
    .join(", ");

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-gutter py-8">
      <header className="space-y-4">
        <p className="text-sm font-semibold text-primary">Organization</p>
        <h1 className="text-4xl font-semibold tracking-tight">{organization.name}</h1>
        <p className="text-sm text-muted-foreground">
          Evidence status: <span className="font-medium text-foreground">{evidenceLabel(organization.evidenceStatus)}</span>
          {" "}· This status reflects the platform’s current evidence review state and is not inferred from profile details.
        </p>
        {organization.website && (
          <a
            className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
            href={organization.website}
            target="_blank"
            rel="noreferrer"
          >
            Visit organization website
          </a>
        )}
      </header>

      <section aria-labelledby="organization-overview-heading" className="space-y-4">
        <h2 id="organization-overview-heading" className="text-2xl font-semibold">Overview</h2>
        <Card>
          <CardContent className="grid gap-6 p-6 sm:grid-cols-2">
            {organization.industry && (
              <div><h3 className="font-medium">Industry</h3><p className="mt-1 text-muted-foreground">{organization.industry}</p></div>
            )}
            {organization.organizationType && (
              <div><h3 className="font-medium">Organization type</h3><p className="mt-1 text-muted-foreground">{organization.organizationType}</p></div>
            )}
            {headquarters && (
              <div><h3 className="font-medium">Headquarters</h3><p className="mt-1 text-muted-foreground">{headquarters}</p></div>
            )}
            {organization.description && (
              <div className="sm:col-span-2">
                <h3 className="font-medium">About</h3>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{organization.description}</p>
              </div>
            )}
            {!organization.industry && !organization.organizationType && !headquarters && !organization.description && (
              <p className="text-muted-foreground sm:col-span-2">No additional public overview has been provided.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="organization-opportunities-heading" className="space-y-4">
        <div>
          <h2 id="organization-opportunities-heading" className="text-2xl font-semibold">Open opportunities</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Showing up to 20 most recently published opportunities that are currently approved and active.
          </p>
        </div>
        {opportunities.length === 0 ? (
          <p className="rounded-lg border border-border p-6 text-muted-foreground">There are no public opportunities at this time.</p>
        ) : (
          <div className="grid gap-4">
            {opportunities.map((opportunity) => (
              <Card key={opportunity.id}>
                <CardHeader>
                  <CardTitle>{opportunity.title}</CardTitle>
                  <CardDescription>
                    {[opportunity.location, opportunity.employmentType, opportunity.workplaceArrangement, opportunity.experienceLevel]
                      .filter(Boolean)
                      .join(" · ")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{opportunity.description}</p>
                  {formatDate(opportunity.applicationDeadline) && (
                    <p className="text-sm text-muted-foreground">
                      Apply by {formatDate(opportunity.applicationDeadline)}
                    </p>
                  )}
                  <Button variant="outline" asChild>
                    <a href={`/jobs/${opportunity.id}`}>View opportunity</a>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
