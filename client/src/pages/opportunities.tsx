import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { BriefcaseBusiness, Building2, MapPin, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Opportunity = {
  id: number;
  title: string;
  organization: string;
  description: string;
  employmentType: string;
  workplaceArrangement: string;
  experienceLevel: string;
  location: string;
  compensation: string | null;
  organizationEvidence: string;
};

const filters = [
  ["skill", "Required skill", "e.g. Threat hunting"],
  ["specialization", "Specialization", "e.g. Cloud security"],
  ["location", "Location", "City, region, or remote"],
  ["organization", "Organization", "Organization name"],
] as const;

export default function OpportunitiesPage() {
  const [values, setValues] = useState<Record<string, string>>({
    q: "",
    skill: "",
    specialization: "",
    level: "",
    type: "",
    workType: "",
    location: "",
    organization: "",
    sort: "newest",
  });
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["/api/opportunities", values, page],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(values).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      params.set("page", String(page));
      const response = await fetch(`/api/opportunities?${params}`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load public opportunities");
      return response.json() as Promise<{ opportunities: Opportunity[]; page: number; limit: number }>;
    },
  });

  const update = (key: string, value: string) => {
    setPage(1);
    setValues((current) => ({ ...current, [key]: value }));
  };
  const hasFilters = Object.entries(values).some(([key, value]) => key !== "sort" && value);
  const opportunities = query.data?.opportunities ?? [];

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Opportunity discovery</p>
        <h1 className="text-page-title">Cybersecurity opportunities</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Explore currently published listings. Organization evidence is shown separately from
          publication status; an unverified organization is not represented as verified.
        </p>
      </header>

      <section aria-label="Filter opportunities" className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2 sm:col-span-2 lg:col-span-4">
          <Label htmlFor="opportunity-search">Search opportunities</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="opportunity-search" value={values.q} onChange={(event) => update("q", event.target.value)} placeholder="Title, organization, description, or location" className="pl-9" />
          </div>
        </div>
        {filters.map(([key, label, placeholder]) => (
          <div className="space-y-2" key={key}>
            <Label htmlFor={`opportunity-${key}`}>{label}</Label>
            <Input id={`opportunity-${key}`} value={values[key]} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} />
          </div>
        ))}
        <div className="space-y-2">
          <Label htmlFor="opportunity-level">Experience level</Label>
          <select id="opportunity-level" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={values.level} onChange={(event) => update("level", event.target.value)}>
            <option value="">All levels</option>
            {["entry", "early-career", "mid", "senior", "lead", "other"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="opportunity-employment">Employment type</Label>
          <select id="opportunity-employment" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={values.type} onChange={(event) => update("type", event.target.value)}>
            <option value="">All types</option>
            <option value="full-time">Full-time</option><option value="part-time">Part-time</option>
            <option value="contract">Contract</option><option value="internship">Internship</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="opportunity-workplace">Workplace arrangement</Label>
          <select id="opportunity-workplace" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={values.workType} onChange={(event) => update("workType", event.target.value)}>
            <option value="">All arrangements</option>
            <option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="opportunity-sort">Sort by</Label>
          <select id="opportunity-sort" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={values.sort} onChange={(event) => update("sort", event.target.value)}>
            <option value="newest">Recently published</option><option value="deadline">Closing soon</option><option value="title">Title</option>
          </select>
        </div>
        {hasFilters && <div className="flex items-end"><Button variant="outline" onClick={() => { setPage(1); setValues({ q: "", skill: "", specialization: "", level: "", type: "", workType: "", location: "", organization: "", sort: "newest" }); }}>Clear filters</Button></div>}
      </section>

      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading opportunities">
          {[0, 1, 2].map((item) => <div key={item} className="h-56 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : query.isError ? (
        <Card><CardContent className="flex flex-col items-start gap-3 py-8">
          <p role="alert" className="text-muted-foreground">Opportunities could not be loaded.</p>
          <Button variant="outline" onClick={() => void query.refetch()}>Try again</Button>
        </CardContent></Card>
      ) : opportunities.length === 0 ? (
        <>
          <Card><CardContent className="py-10 text-center">
            <BriefcaseBusiness className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No public opportunities found</h2>
            <p className="mt-2 text-sm text-muted-foreground">{hasFilters ? "Try changing or clearing the filters." : "There are no active public listings right now. Please check back later."}</p>
            {page > 1 && <Button className="mt-4" variant="outline" onClick={() => setPage((value) => value - 1)}>Previous page</Button>}
          </CardContent></Card>
        </>
      ) : (
        <>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {opportunities.map((opportunity) => (
              <li key={opportunity.id}>
                <Card className="h-full transition-colors hover:border-primary/60">
                  <CardHeader>
                    <CardTitle className="text-lg">{opportunity.title}</CardTitle>
                    <CardDescription className="flex items-center gap-2"><Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />{opportunity.organization}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-4">
                    <p className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />{opportunity.location}</p>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{opportunity.employmentType}</Badge>
                      <Badge variant="secondary">{opportunity.experienceLevel}</Badge>
                      <Badge variant="secondary">{opportunity.workplaceArrangement}</Badge>
                      <Badge variant="outline">
                        Organization evidence: {opportunity.organizationEvidence.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{opportunity.description}</p>
                    {opportunity.compensation && <p className="text-sm font-medium">{opportunity.compensation}</p>}
                    <Button className="mt-auto w-full" variant="outline" asChild><Link href={`/jobs/${opportunity.id}`}>View opportunity</Link></Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          <nav aria-label="Opportunity results pages" className="mt-8 flex justify-center gap-3">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <span className="self-center text-sm text-muted-foreground">Page {page}</span>
            <Button variant="outline" disabled={opportunities.length < (query.data?.limit ?? 20)} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </nav>
        </>
      )}
    </main>
  );
}
