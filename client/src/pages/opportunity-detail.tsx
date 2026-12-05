import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { ArrowLeft, BriefcaseBusiness, Building2, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Opportunity = {
  id: number;
  title: string;
  organization: string;
  description: string;
  responsibilities: string;
  requirements: string;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequirements: string;
  employmentType: string;
  workplaceArrangement: string;
  experienceLevel: string;
  location: string;
  compensation: string | null;
  specialization: string | null;
  applicationDeadline: string | null;
  applicationInstructions: string;
  publishedAt: string;
  organizationEvidence: string;
};

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  if (!children) return null;
  return <section className="space-y-2"><h2 className="text-lg font-semibold">{title}</h2><div className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{children}</div></section>;
}

export default function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ["/api/opportunities", id],
    queryFn: async () => {
      const response = await fetch(`/api/opportunities/${encodeURIComponent(id)}`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load opportunity");
      return response.json() as Promise<{ opportunity: Opportunity }>;
    },
    enabled: Boolean(id),
  });

  if (query.isLoading) return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Loading opportunity…</main>;
  if (query.isError) {
    return <main className="mx-auto max-w-4xl px-gutter py-12">
      <Card><CardContent className="flex flex-col items-start gap-3 py-8">
        <p role="alert">Opportunity details could not be loaded.</p>
        <Button variant="outline" onClick={() => void query.refetch()}>Try again</Button>
        <Button variant="link" asChild><Link href="/jobs">Back to opportunities</Link></Button>
      </CardContent></Card>
    </main>;
  }
  if (!query.data?.opportunity) return <main className="mx-auto max-w-4xl px-gutter py-12"><h1 className="text-2xl font-semibold">Opportunity not found</h1><p className="mt-2 text-muted-foreground">This listing may have closed or is no longer public.</p><Button className="mt-5" variant="outline" asChild><Link href="/jobs">Browse opportunities</Link></Button></main>;

  const opportunity = query.data.opportunity;
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-gutter py-8">
      <Button variant="ghost" size="sm" asChild><Link href="/jobs"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Back to opportunities</Link></Button>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl sm:text-3xl">{opportunity.title}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-2 text-base">
            <span className="inline-flex items-center gap-2"><Building2 className="h-4 w-4" aria-hidden="true" />{opportunity.organization}</span>
            <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4" aria-hidden="true" />{opportunity.location}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{opportunity.employmentType}</Badge>
            <Badge variant="secondary">{opportunity.workplaceArrangement}</Badge>
            <Badge variant="secondary">{opportunity.experienceLevel}</Badge>
            <Badge variant="outline">
              Organization evidence: {opportunity.organizationEvidence.replaceAll("_", " ")}
            </Badge>
            {opportunity.specialization && <Badge variant="outline">{opportunity.specialization}</Badge>}
          </div>
          {opportunity.compensation && <p className="font-medium">{opportunity.compensation}</p>}
          {opportunity.applicationDeadline && <p className="text-sm text-muted-foreground">Applications close {new Date(opportunity.applicationDeadline).toLocaleDateString(undefined, { timeZone: "UTC" })}.</p>}

          <DetailSection title="About the role">{opportunity.description}</DetailSection>
          <DetailSection title="Responsibilities">{opportunity.responsibilities}</DetailSection>
          <DetailSection title="Required skills">{opportunity.requiredSkills.join(", ") || opportunity.requirements}</DetailSection>
          <DetailSection title="Preferred skills">{opportunity.preferredSkills.join(", ")}</DetailSection>
          <DetailSection title="Experience requirements">{opportunity.experienceRequirements}</DetailSection>
          <DetailSection title="Application instructions">{opportunity.applicationInstructions}</DetailSection>

          <div className="border-t border-border pt-5">
            <p className="mb-3 text-xs text-muted-foreground">
              This listing is published after platform moderation. Neither the organization nor
              the vacancy is represented as independently verified.
            </p>
            <p className="mb-4 text-sm text-muted-foreground">
              Applications use your existing professional profile. You choose the profile sections
              shared with this organization before submitting; hidden sections and account email
              are not included automatically.
            </p>
            <Button asChild><Link href={`/jobs/${opportunity.id}/apply`}><BriefcaseBusiness className="mr-2 h-4 w-4" aria-hidden="true" />Apply with professional profile</Link></Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
