import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BriefcaseBusiness, MapPin } from "lucide-react";
import { Link } from "wouter";
import type { Job } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function OpportunityPreview() {
  const { data: jobs, isLoading, isError, refetch } = useQuery<Job[]>({
    queryKey: ["/api/jobs"],
  });
  const publicJobs = (jobs ?? [])
    .filter((job) => job.status === "approved" && job.isActive)
    .slice(0, 3);

  return (
    <section id="opportunities" className="border-y border-border py-section">
      <div className="mx-auto max-w-wide px-gutter">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-3 text-sm font-semibold text-primary">Opportunity discovery</p>
            <h2 className="text-page-title">Explore cybersecurity roles</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              Public listings are sourced from the existing opportunities directory. Applications
              and candidate search are not currently part of the platform.
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link href="/jobs">Browse all opportunities <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3" role="status" aria-label="Loading opportunities">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-36 animate-pulse rounded-lg border border-border bg-muted" />
            ))}
          </div>
        ) : isError ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-3 py-6">
              <p role="alert" className="text-muted-foreground">Opportunities could not be loaded.</p>
              <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
            </CardContent>
          </Card>
        ) : publicJobs.length === 0 ? (
          <Card>
            <CardContent className="py-8">
              <p className="font-medium">No public opportunities are listed right now.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Check back later or explore the other public areas of CyberConnect.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-3">
            {publicJobs.map((job) => (
              <li key={job.id}>
                <Card className="h-full transition-colors hover:border-primary/60">
                  <CardContent className="flex h-full flex-col p-5">
                    <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <BriefcaseBusiness className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="font-semibold leading-snug">{job.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{job.company}</p>
                    <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {job.location}
                    </p>
                    <Button variant="link" className="mt-auto justify-start px-0 pt-5" asChild>
                      <Link href={`/jobs/${job.id}`}>View listing <ArrowRight aria-hidden="true" /></Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
