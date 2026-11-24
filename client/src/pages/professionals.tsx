import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PublicProfessional {
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  avatarUrl: string | null;
  location: string | null;
  professionalStatus: string | null;
  specialization: string | null;
  experienceLevel: string | null;
  skills?: Array<{ name: string; claimStatus: string }>;
}

interface DirectoryResponse {
  profiles: PublicProfessional[];
}

const experienceLevels = [
  ["", "Any experience level"],
  ["entry", "Entry"],
  ["early-career", "Early career"],
  ["mid", "Mid-level"],
  ["senior", "Senior"],
  ["lead", "Lead"],
  ["other", "Other"],
];

export default function ProfessionalsPage() {
  const [form, setForm] = useState({
    query: "",
    skill: "",
    specialization: "",
    experienceLevel: "",
    location: "",
  });
  const [activeFilters, setActiveFilters] = useState(form);
  const params = new URLSearchParams();
  if (activeFilters.query.trim()) params.set("q", activeFilters.query.trim());
  if (activeFilters.skill.trim()) params.set("skill", activeFilters.skill.trim());
  if (activeFilters.specialization.trim()) params.set("specialization", activeFilters.specialization.trim());
  if (activeFilters.experienceLevel) params.set("experienceLevel", activeFilters.experienceLevel);
  if (activeFilters.location.trim()) params.set("location", activeFilters.location.trim());
  params.set("limit", "20");
  const queryPath = `/api/professionals?${params.toString()}`;

  const directoryQuery = useQuery<DirectoryResponse>({ queryKey: [queryPath] });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActiveFilters({ ...form });
  }

  function resetSearch() {
    const empty = { query: "", skill: "", specialization: "", experienceLevel: "", location: "" };
    setForm(empty);
    setActiveFilters(empty);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-gutter py-12">
      <header className="max-w-3xl space-y-3">
        <p className="text-sm font-medium text-primary">Professional Network</p>
        <h1 className="text-4xl font-semibold tracking-tight">Discover cybersecurity professionals</h1>
        <p className="text-lg text-muted-foreground">
          Find professionals who have chosen to make their profile discoverable. Claims and credentials are self-reported unless explicitly noted as evidence submitted and not reviewed.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle><h2>Search public profiles</h2></CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2 sm:col-span-2 lg:col-span-3">
              <label htmlFor="professional-search" className="text-sm font-medium">Name, headline, specialization, or public skills</label>
              <Input id="professional-search" value={form.query} maxLength={100} onChange={(event) => setForm((current) => ({ ...current, query: event.target.value }))} placeholder="Search public profile information" />
            </div>
            <div className="space-y-2">
              <label htmlFor="professional-skill-filter" className="text-sm font-medium">Exact skill</label>
              <Input id="professional-skill-filter" value={form.skill} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, skill: event.target.value }))} placeholder="e.g. threat hunting" />
            </div>
            <div className="space-y-2">
              <label htmlFor="professional-specialization-filter" className="text-sm font-medium">Specialization</label>
              <Input id="professional-specialization-filter" value={form.specialization} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, specialization: event.target.value }))} placeholder="e.g. cloud security" />
            </div>
            <div className="space-y-2">
              <label htmlFor="professional-location-filter" className="text-sm font-medium">City or region</label>
              <Input id="professional-location-filter" value={form.location} maxLength={100} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} placeholder="Broad location only" />
            </div>
            <div className="space-y-2">
              <label htmlFor="professional-level-filter" className="text-sm font-medium">Experience level</label>
              <select id="professional-level-filter" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={form.experienceLevel} onChange={(event) => setForm((current) => ({ ...current, experienceLevel: event.target.value }))}>
                {experienceLevels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <Button type="submit"><Search className="mr-2 h-4 w-4" aria-hidden="true" />Search</Button>
              <Button type="button" variant="outline" onClick={resetSearch}>Reset filters</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="public-professionals-heading">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="public-professionals-heading" className="text-2xl font-semibold">Discoverable profiles</h2>
          <p className="text-sm text-muted-foreground">Showing up to 20 results</p>
        </div>
        {directoryQuery.isLoading ? (
          <p role="status" className="py-8 text-muted-foreground">Searching public profiles…</p>
        ) : directoryQuery.isError ? (
          <Card>
            <CardContent className="space-y-3 py-8">
              <p role="alert">Professional profiles could not be loaded.</p>
              <Button variant="outline" onClick={() => directoryQuery.refetch()}>Try again</Button>
            </CardContent>
          </Card>
        ) : directoryQuery.data?.profiles.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {directoryQuery.data.profiles.map((profile) => (
              <Card key={profile.userId}>
                <CardContent className="flex h-full flex-col gap-4 p-6">
                  <div className="flex items-start gap-4">
                    {profile.avatarUrl ? (
                      <img src={profile.avatarUrl} alt={`${profile.displayName}'s profile`} className="h-12 w-12 rounded-full border border-border object-cover" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
                        <Users className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-semibold">{profile.displayName}</h3>
                      {profile.headline && <p className="text-sm text-muted-foreground">{profile.headline}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    {profile.specialization && <span>{profile.specialization}</span>}
                    {profile.experienceLevel && <span>{profile.experienceLevel}</span>}
                    {profile.location && <span>{profile.location}</span>}
                  </div>
                  {profile.bio && <p className="line-clamp-3 text-sm">{profile.bio}</p>}
                  {profile.skills?.length ? (
                    <div className="flex flex-wrap gap-2" aria-label="Public self-reported skills">
                      {profile.skills.slice(0, 5).map((skill, index) => (
                        <span key={`${skill.name}-${index}`} className="rounded-full border border-border px-2.5 py-1 text-xs">
                          {skill.name} · {skill.claimStatus}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <Button variant="outline" className="mt-auto w-fit" asChild>
                    <Link href={`/professionals/${encodeURIComponent(profile.userId)}`}>View public profile</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-10 text-center">
              <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <h3 className="font-semibold">No discoverable profiles found</h3>
              <p className="mt-2 text-sm text-muted-foreground">Try changing your filters, or create a profile and opt in to public discovery.</p>
              <Button className="mt-4" variant="outline" asChild><Link href="/register">Create an account</Link></Button>
            </CardContent>
          </Card>
        )}
      </section>
    </main>
  );
}
