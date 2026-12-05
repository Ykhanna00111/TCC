import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Building2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PublicOrganization = {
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

type DirectoryResponse = {
  organizations: PublicOrganization[];
  page: number;
  limit: number;
  hasMore: boolean;
};

const emptyFilters = {
  q: "",
  industry: "",
  organizationType: "",
  country: "",
  city: "",
};

const industryOptions = [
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

const organizationTypeOptions = [
  ["company", "Company"],
  ["nonprofit", "Nonprofit"],
  ["government", "Government"],
  ["educational-institution", "Educational institution"],
  ["community-group", "Community group"],
  ["other", "Other"],
];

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

export default function OrganizationDirectoryPage() {
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [validationMessage, setValidationMessage] = useState("");

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  params.set("limit", "20");
  const queryPath = `/api/organizations?${params.toString()}`;
  const directoryQuery = useQuery({
    queryKey: [queryPath],
    queryFn: async () => {
      const response = await fetch(queryPath);
      if (!response.ok) throw new Error("Unable to load public organizations.");
      return response.json() as Promise<DirectoryResponse>;
    },
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = {
      q: draft.q.trim(),
      industry: draft.industry,
      organizationType: draft.organizationType,
      country: draft.country.trim(),
      city: draft.city.trim(),
    };
    if ([normalized.q, normalized.country, normalized.city].some((value) => value && value.length < 2)) {
      setValidationMessage("Name, country, and city searches must contain at least two characters.");
      return;
    }
    setValidationMessage("");
    setPage(1);
    setFilters(normalized);
  }

  function resetSearch() {
    setDraft(emptyFilters);
    setFilters(emptyFilters);
    setPage(1);
    setValidationMessage("");
  }

  const organizations = directoryQuery.data?.organizations ?? [];
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-gutter py-12">
      <header className="max-w-3xl space-y-3">
        <p className="text-sm font-semibold text-primary">Organization Network</p>
        <h1 className="text-4xl font-semibold tracking-tight">Discover organizations</h1>
        <p className="text-lg text-muted-foreground">
          Browse organizations that have explicitly chosen to publish a public profile. Evidence
          status is shown as recorded and is not inferred from organization details.
        </p>
      </header>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={submitSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="organization-search">Organization name</Label>
              <Input
                id="organization-search"
                value={draft.q}
                maxLength={100}
                minLength={2}
                onChange={(event) => setDraft((current) => ({ ...current, q: event.target.value }))}
                placeholder="Search public organization names"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="organization-industry-filter">Industry</Label>
              <select
                id="organization-industry-filter"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.industry}
                onChange={(event) => setDraft((current) => ({ ...current, industry: event.target.value }))}
              >
                <option value="">All industries</option>
                {industryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="organization-type-filter">Organization type</Label>
              <select
                id="organization-type-filter"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.organizationType}
                onChange={(event) => setDraft((current) => ({ ...current, organizationType: event.target.value }))}
              >
                <option value="">All organization types</option>
                {organizationTypeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="organization-country-filter">Country</Label>
              <Input
                id="organization-country-filter"
                value={draft.country}
                maxLength={100}
                minLength={2}
                onChange={(event) => setDraft((current) => ({ ...current, country: event.target.value }))}
                placeholder="Country name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="organization-city-filter">City</Label>
              <Input
                id="organization-city-filter"
                value={draft.city}
                maxLength={100}
                minLength={2}
                onChange={(event) => setDraft((current) => ({ ...current, city: event.target.value }))}
                placeholder="City name"
              />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <Button type="submit"><Search className="h-4 w-4" aria-hidden="true" />Search</Button>
              <Button type="button" variant="outline" onClick={resetSearch}>Reset filters</Button>
            </div>
            {validationMessage && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-3">
                {validationMessage}
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="organization-results-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="organization-results-heading" className="text-2xl font-semibold">Public organization profiles</h2>
          <p className="text-sm text-muted-foreground">
            Showing up to {directoryQuery.data?.limit ?? 20} results · Sorted alphabetically by name
          </p>
        </div>
        {directoryQuery.isLoading ? (
          <p role="status" className="py-8 text-muted-foreground">Searching public organizations…</p>
        ) : directoryQuery.isError ? (
          <Card>
            <CardContent className="space-y-3 py-8">
              <p role="alert">Organization directory could not be loaded.</p>
              <Button variant="outline" onClick={() => void directoryQuery.refetch()}>Try again</Button>
            </CardContent>
          </Card>
        ) : organizations.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <Building2 className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <h3 className="font-semibold">No public organizations found</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {hasFilters
                  ? "Try changing or clearing the filters."
                  : "No organizations have published a public profile yet."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <ul className="grid gap-4 md:grid-cols-2">
              {organizations.map((organization) => {
                const location = [organization.headquartersCity, organization.headquartersCountry]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li key={organization.id}>
                    <Card className="h-full">
                      <CardContent className="flex h-full flex-col gap-4 p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className="text-lg font-semibold">
                            <Link
                              className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              href={`/organizations/${encodeURIComponent(organization.id)}`}
                            >
                              {organization.name}
                            </Link>
                          </h3>
                          <Badge variant="outline">{evidenceLabel(organization.evidenceStatus)}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                          {organization.industry && <span>{organization.industry}</span>}
                          {organization.organizationType && <span>{organization.organizationType}</span>}
                          {location && <span>{location}</span>}
                        </div>
                        {organization.description && (
                          <p className="line-clamp-3 text-sm text-muted-foreground">{organization.description}</p>
                        )}
                        {organization.website && (
                          <a
                            className="w-fit text-sm text-primary underline underline-offset-4"
                            href={organization.website}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Organization website
                          </a>
                        )}
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
            <nav aria-label="Organization directory result pages" className="flex justify-center gap-3">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span className="self-center text-sm text-muted-foreground">Page {page}</span>
              <Button
                variant="outline"
                disabled={!directoryQuery.data?.hasMore}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </nav>
          </>
        )}
      </section>
    </main>
  );
}
