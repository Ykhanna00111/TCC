import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "wouter";
import type { OwnerProfessionalProfile } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type OpportunityBrief = { id: number; title: string; organization: string };
type SectionKey = "identity" | "headline" | "bio" | "location" | "specialization" | "experienceLevel" | "skills" | "experience" | "education" | "certifications" | "projects" | "contactEmail";
const profileSections: Array<{ key: SectionKey; label: string; detail: string }> = [
  { key: "identity", label: "Name", detail: "Your account name, included only when selected." },
  { key: "headline", label: "Professional headline", detail: "Your existing profile headline." },
  { key: "bio", label: "Biography", detail: "Your professional profile biography." },
  { key: "location", label: "Location", detail: "The broad location saved on your professional profile." },
  { key: "specialization", label: "Specialization", detail: "Your selected cybersecurity specialization." },
  { key: "experienceLevel", label: "Experience level", detail: "Your selected experience level." },
  { key: "skills", label: "Skills", detail: "The skills you have entered; they are not represented as verified." },
  { key: "experience", label: "Experience", detail: "Work history sections, excluding private evidence references." },
  { key: "education", label: "Education", detail: "Education entries, excluding private evidence references." },
  { key: "certifications", label: "Certifications", detail: "Certification names and dates, excluding credential IDs and references." },
  { key: "projects", label: "Projects", detail: "Project descriptions and optional project links, excluding private evidence references." },
  { key: "contactEmail", label: "Professional contact email", detail: "Available only if separate contact sharing is enabled on your profile; your account email is never used." },
];

export default function ApplicationSubmitPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<SectionKey[]>([]);
  const [consent, setConsent] = useState(false);
  const opportunityQuery = useQuery({
    queryKey: ["/api/opportunities", id],
    queryFn: async () => {
      const response = await fetch(`/api/opportunities/${encodeURIComponent(id)}`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load opportunity");
      return response.json() as Promise<{ opportunity: OpportunityBrief }>;
    },
    enabled: Boolean(id),
  });
  const profileQuery = useQuery({
    queryKey: ["/api/professional-profile/me"],
    queryFn: async () => {
      const response = await fetch("/api/professional-profile/me", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load your profile");
      return response.json() as Promise<{ profile: OwnerProfessionalProfile | null }>;
    },
  });
  const submitMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/opportunities/${encodeURIComponent(id)}/applications`, {
        sharedSections: selected,
        consentAccepted: true,
        consentVersion: "m1.5-v1",
      });
      return response.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["/api/applications/me"] });
      toast({ title: "Application submitted", description: "You can track its status in My applications." });
      setLocation("/my-applications");
    },
    onError: (error) => toast({
      title: "Application was not submitted",
      description: error instanceof Error ? error.message : "Please review your selection and retry.",
      variant: "destructive",
    }),
  });

  const opportunity = opportunityQuery.data?.opportunity;
  const profile = profileQuery.data?.profile;
  const toggle = (key: SectionKey, checked: boolean) => {
    setSelected((current) => checked ? [...current, key] : current.filter((value) => value !== key));
  };

  if (opportunityQuery.isLoading || profileQuery.isLoading) return <main className="mx-auto max-w-3xl px-gutter py-12" role="status">Preparing your application…</main>;
  if (opportunityQuery.isError || profileQuery.isError) return <main className="mx-auto max-w-3xl px-gutter py-12"><p role="alert">The opportunity or profile could not be loaded.</p><Button className="mt-4" variant="outline" onClick={() => { void opportunityQuery.refetch(); void profileQuery.refetch(); }}>Try again</Button></main>;
  if (!opportunity) return <main className="mx-auto max-w-3xl px-gutter py-12"><h1 className="text-xl font-semibold">Opportunity unavailable</h1><p className="mt-2 text-muted-foreground">This listing is not accepting applications.</p><Button className="mt-4" variant="outline" asChild><Link href="/jobs">Browse opportunities</Link></Button></main>;
  if (!profile) return <main className="mx-auto max-w-3xl space-y-4 px-gutter py-12"><h1 className="text-2xl font-semibold">Set up your professional profile</h1><p className="text-muted-foreground">Applications reuse your existing professional profile. Your profile remains private unless you separately opt into public discovery.</p><Button asChild><Link href="/professional-profile">Create professional profile</Link></Button></main>;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-gutter py-8">
      <header>
        <p className="text-sm font-semibold text-primary">Application privacy</p>
        <h1 className="mt-2 text-3xl font-semibold">Apply for {opportunity.title}</h1>
        <p className="mt-2 text-muted-foreground">Receiving organization: <strong className="text-foreground">{opportunity.organization}</strong></p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle><h2>Choose what to share</h2></CardTitle>
          <CardDescription>Only the sections you select below will be copied into this application. The employer will not get general access to your profile.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {profileSections.map(({ key, label, detail }) => (
            <div key={key} className="flex items-start gap-3 border-b border-border pb-4 last:border-0 last:pb-0">
              <Checkbox
                id={`share-${key}`}
                checked={selected.includes(key)}
                disabled={key === "contactEmail" && (!profile.contactEmail || !profile.showContactInfo)}
                onCheckedChange={(checked) => toggle(key, checked === true)}
              />
              <div className="space-y-1">
                <label htmlFor={`share-${key}`} className="cursor-pointer text-sm font-medium">{label}</label>
                <p className="text-sm text-muted-foreground">
                  {key === "contactEmail" && (!profile.contactEmail || !profile.showContactInfo)
                    ? "Configure and enable the separate contact email in your professional profile first."
                    : detail}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle><h2>Consent</h2></CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            CyberConnect will send the selected profile information above to <strong className="text-foreground">{opportunity.organization}</strong> for consideration for <strong className="text-foreground">{opportunity.title}</strong>. The submitted copy and your selection are recorded with this application. The organization may use it for this recruitment process. Your account email, private evidence references, credential IDs, and unselected sections are excluded. Application information is retained for up to 12 months after submission, or up to 30 days after you withdraw, whichever is sooner, then deleted.
          </p>
          <div className="flex items-start gap-3">
            <Checkbox id="application-consent" checked={consent} onCheckedChange={(checked) => setConsent(checked === true)} />
            <label htmlFor="application-consent" className="cursor-pointer text-sm">I consent to sharing only the selected sections with this organization for this opportunity.</label>
          </div>
          {submitMutation.isError && <p role="alert" className="text-sm text-destructive">The application was not submitted. Check the information above and try again.</p>}
          <div className="flex flex-wrap gap-3">
            <Button disabled={!consent || selected.length === 0 || submitMutation.isPending} onClick={() => submitMutation.mutate()}>
              {submitMutation.isPending ? "Submitting…" : "Submit application"}
            </Button>
            <Button variant="outline" asChild><Link href={`/jobs/${opportunity.id}`}>Cancel</Link></Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
