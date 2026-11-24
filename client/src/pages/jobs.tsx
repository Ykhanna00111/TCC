import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { BriefcaseBusiness, Building2, MapPin, Search } from "lucide-react";
import type { Job } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function JobsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [workTypeFilter, setWorkTypeFilter] = useState("all");
  const { data: jobs, isLoading, isError, refetch } = useQuery<Job[]>({
    queryKey: ["/api/jobs"],
  });

  const filteredJobs = useMemo(() => {
    const search = searchTerm.trim().toLocaleLowerCase();
    return (jobs ?? []).filter((job) => {
      if (job.status !== "approved" || !job.isActive) return false;
      const matchesSearch = !search || [job.title, job.company, job.location]
        .some((value) => value.toLocaleLowerCase().includes(search));
      return matchesSearch
        && (typeFilter === "all" || job.type === typeFilter)
        && (levelFilter === "all" || job.level === levelFilter)
        && (workTypeFilter === "all" || job.workType === workTypeFilter);
    });
  }, [jobs, searchTerm, typeFilter, levelFilter, workTypeFilter]);

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Opportunity discovery</p>
        <h1 className="text-page-title">Cybersecurity opportunities</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Browse active, approved public listings. Applications and candidate discovery are not
          currently available on CyberConnect.
        </p>
      </header>

      <section aria-label="Filter opportunities" className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="job-search">Search roles</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="job-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Title, company, location" className="pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="job-type">Role type</Label>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger id="job-type"><SelectValue placeholder="All types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="full-time">Full time</SelectItem>
              <SelectItem value="part-time">Part time</SelectItem>
              <SelectItem value="contract">Contract</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="job-level">Experience level</Label>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger id="job-level"><SelectValue placeholder="All levels" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              <SelectItem value="entry">Entry</SelectItem>
              <SelectItem value="mid">Mid-level</SelectItem>
              <SelectItem value="senior">Senior</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="job-work-type">Work arrangement</Label>
          <Select value={workTypeFilter} onValueChange={setWorkTypeFilter}>
            <SelectTrigger id="job-work-type"><SelectValue placeholder="All arrangements" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All arrangements</SelectItem>
              <SelectItem value="remote">Remote</SelectItem>
              <SelectItem value="onsite">On-site</SelectItem>
              <SelectItem value="hybrid">Hybrid</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading opportunities">
          {[0, 1, 2].map((item) => <div key={item} className="h-56 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <p role="alert" className="text-muted-foreground">Opportunities could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : filteredJobs.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <BriefcaseBusiness className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No public opportunities found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {searchTerm || typeFilter !== "all" || levelFilter !== "all" || workTypeFilter !== "all"
                ? "Try changing or clearing the filters."
                : "There are no active public listings right now. Please check back later."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredJobs.map((job) => (
            <li key={job.id}>
              <Card className="h-full transition-colors hover:border-primary/60">
                <CardHeader>
                  <CardTitle className="text-lg">{job.title}</CardTitle>
                  <CardDescription className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />{job.company}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />{job.location}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{job.type}</Badge>
                    <Badge variant="secondary">{job.level}</Badge>
                    <Badge variant="secondary">{job.workType}</Badge>
                  </div>
                  <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{job.description}</p>
                  {job.salary ? <p className="text-sm font-medium">{job.salary}</p> : null}
                  <Button className="mt-auto w-full" variant="outline" asChild>
                    <Link href={`/jobs/${job.id}`}>View listing</Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
