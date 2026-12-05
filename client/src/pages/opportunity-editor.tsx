import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "wouter";
import type { OpportunityInput } from "@shared/schema";
import { opportunityInputSchema } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type Organization = {
  id: string;
  name: string;
  permissions: { canManageOpportunities: boolean };
};
type Opportunity = OpportunityInput & { id: number; organizationId: string; publicationStatus: string };
type Draft = Omit<OpportunityInput, "requiredSkills" | "preferredSkills" | "salary" | "applicationDeadline" | "specialization"> & {
  requiredSkills: string;
  preferredSkills: string;
  salary: string;
  applicationDeadline: string;
  specialization: string;
};

const emptyDraft: Draft = {
  title: "",
  description: "",
  responsibilities: "",
  requiredSkills: "",
  preferredSkills: "",
  experienceRequirements: "",
  type: "full-time",
  workType: "remote",
  level: "entry",
  location: "Remote",
  salary: "",
  applicationDeadline: "",
  applicationInstructions: "",
  specialization: "",
};

function splitSkills(value: string) {
  return value.split(",").map((skill) => skill.trim()).filter(Boolean);
}

export default function OpportunityEditorPage() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id && id !== "new");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const queryParams = new URLSearchParams(window.location.search);
  const [organizationId, setOrganizationId] = useState(queryParams.get("organizationId") ?? "");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [validationMessage, setValidationMessage] = useState("");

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
    enabled: editing,
  });

  useEffect(() => {
    if (!editing) return;
    const opportunity = opportunitiesQuery.data?.opportunities.find((item) => String(item.id) === id);
    if (!opportunity) return;
    setOrganizationId(opportunity.organizationId);
    setDraft({
      title: opportunity.title,
      description: opportunity.description,
      responsibilities: opportunity.responsibilities,
      requiredSkills: opportunity.requiredSkills.join(", "),
      preferredSkills: opportunity.preferredSkills.join(", "),
      experienceRequirements: opportunity.experienceRequirements,
      type: opportunity.type,
      workType: opportunity.workType,
      level: opportunity.level,
      location: opportunity.location,
      salary: opportunity.salary ?? "",
      applicationDeadline: opportunity.applicationDeadline ? new Date(opportunity.applicationDeadline).toISOString().slice(0, 10) : "",
      applicationInstructions: opportunity.applicationInstructions,
      specialization: opportunity.specialization ?? "",
    });
  }, [editing, id, opportunitiesQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (input: OpportunityInput) => {
      if (editing) return apiRequest("PATCH", `/api/employer/opportunities/${id}`, input);
      return apiRequest("POST", `/api/employer/organizations/${encodeURIComponent(organizationId)}/opportunities`, input);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/employer/opportunities"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/opportunities"] });
      toast({ title: editing ? "Opportunity updated" : "Draft opportunity created", description: "Publishing is a separate lifecycle action and requires review before public visibility." });
      setLocation("/employer/dashboard");
    },
    onError: (error) => toast({ title: "Opportunity was not saved", description: error instanceof Error ? error.message : "Check the form and retry.", variant: "destructive" }),
  });

  const setField = (key: keyof Draft, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setValidationMessage("");
    const parsed = opportunityInputSchema.safeParse({
      ...draft,
      requiredSkills: splitSkills(draft.requiredSkills),
      preferredSkills: splitSkills(draft.preferredSkills),
      salary: draft.salary.trim() || null,
      applicationDeadline: draft.applicationDeadline || null,
      specialization: draft.specialization.trim() || null,
    });
    if (!parsed.success) {
      setValidationMessage(parsed.error.issues[0]?.message ?? "Check the opportunity fields.");
      return;
    }
    if (!editing && !organizationId) {
      setValidationMessage("Choose an organization workspace.");
      return;
    }
    saveMutation.mutate(parsed.data);
  };

  if (organizationsQuery.isLoading || (editing && opportunitiesQuery.isLoading)) return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Loading opportunity editor…</main>;
  if (organizationsQuery.isError || (editing && opportunitiesQuery.isError)) return <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12"><p role="alert">Opportunity editing data could not be loaded.</p><Button variant="outline" onClick={() => { void organizationsQuery.refetch(); void opportunitiesQuery.refetch(); }}>Try again</Button></main>;
  const organizations = (organizationsQuery.data?.organizations ?? [])
    .filter((organization) => organization.permissions.canManageOpportunities);
  const opportunity = opportunitiesQuery.data?.opportunities.find((item) => String(item.id) === id);
  if (editing && !opportunity) return <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12"><p role="alert">Opportunity not found or you do not have recruitment access.</p><Button asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button></main>;
  if (!editing && organizations.length === 0) return <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12"><p>{(organizationsQuery.data?.organizations ?? []).length === 0 ? "Create or join an organization workspace before managing opportunities." : "Your organization memberships do not include recruitment permissions."}</p><Button asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button></main>;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-gutter py-8">
      <header><p className="text-sm font-semibold text-primary">Employer workspace</p><h1 className="mt-2 text-3xl font-semibold">{editing ? "Edit opportunity" : "Create opportunity"}</h1><p className="mt-2 text-muted-foreground">New and materially edited listings require platform review before becoming publicly visible.</p></header>
      <Card><CardHeader><CardTitle><h2>Opportunity details</h2></CardTitle><CardDescription>Do not include candidate data or confidential organization information in a public job description.</CardDescription></CardHeader>
        <CardContent><form className="space-y-5" onSubmit={submit}>
          {!editing && <div className="space-y-2"><Label htmlFor="organization">Organization</Label><select id="organization" required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={organizationId} onChange={(event) => setOrganizationId(event.target.value)}><option value="">Select an organization</option>{organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name} · not verified</option>)}</select></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="title">Job title</Label><Input id="title" value={draft.title} onChange={(event) => setField("title", event.target.value)} required minLength={5} maxLength={200} /></div>
            <div className="space-y-2"><Label htmlFor="employment">Employment type</Label><select id="employment" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.type} onChange={(event) => setField("type", event.target.value as Draft["type"])}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option></select></div>
            <div className="space-y-2"><Label htmlFor="workplace">Workplace arrangement</Label><select id="workplace" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.workType} onChange={(event) => setField("workType", event.target.value as Draft["workType"])}><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select></div>
            <div className="space-y-2"><Label htmlFor="level">Experience level</Label><select id="level" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.level} onChange={(event) => setField("level", event.target.value as Draft["level"])}>{["entry", "early-career", "mid", "senior", "lead", "other"].map((level) => <option key={level} value={level}>{level}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="specialization">Specialization (optional)</Label><Input id="specialization" value={draft.specialization} onChange={(event) => setField("specialization", event.target.value)} maxLength={80} /></div>
            <div className="space-y-2"><Label htmlFor="location">Location</Label><Input id="location" value={draft.location} onChange={(event) => setField("location", event.target.value)} required maxLength={120} /></div>
            <div className="space-y-2"><Label htmlFor="compensation">Compensation (optional)</Label><Input id="compensation" value={draft.salary} onChange={(event) => setField("salary", event.target.value)} maxLength={160} placeholder="Range and currency, if available" /></div>
            <div className="space-y-2"><Label htmlFor="deadline">Application deadline (optional)</Label><Input id="deadline" type="date" value={draft.applicationDeadline} onChange={(event) => setField("applicationDeadline", event.target.value)} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="description">Job description</Label><Textarea id="description" value={draft.description} onChange={(event) => setField("description", event.target.value)} required minLength={30} maxLength={12000} rows={6} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="responsibilities">Responsibilities</Label><Textarea id="responsibilities" value={draft.responsibilities} onChange={(event) => setField("responsibilities", event.target.value)} maxLength={8000} rows={4} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="required-skills">Required skills (comma separated)</Label><Input id="required-skills" value={draft.requiredSkills} onChange={(event) => setField("requiredSkills", event.target.value)} placeholder="Incident response, threat hunting" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="preferred-skills">Preferred skills (comma separated)</Label><Input id="preferred-skills" value={draft.preferredSkills} onChange={(event) => setField("preferredSkills", event.target.value)} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="experience-requirements">Experience requirements</Label><Textarea id="experience-requirements" value={draft.experienceRequirements} onChange={(event) => setField("experienceRequirements", event.target.value)} maxLength={3000} rows={3} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="application-instructions">Application instructions</Label><Textarea id="application-instructions" value={draft.applicationInstructions} onChange={(event) => setField("applicationInstructions", event.target.value)} maxLength={3000} rows={3} /></div>
          </div>
          {validationMessage && <p role="alert" className="text-sm text-destructive">{validationMessage}</p>}
          <div className="flex flex-wrap gap-3"><Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving…" : editing ? "Save changes" : "Save as draft"}</Button><Button type="button" variant="outline" asChild><Link href="/employer/dashboard">Cancel</Link></Button></div>
        </form></CardContent>
      </Card>
    </main>
  );
}
