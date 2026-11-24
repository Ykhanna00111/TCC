import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type Application = {
  id: number;
  opportunityId: number;
  opportunityTitle: string;
  organizationName: string;
  sharedSections: string[];
  sharedProfile: Record<string, unknown>;
  status: string;
  candidateMessage: string | null;
  submittedAt: string;
  consentAt: string;
  internalNotes: Array<{ id: number; body: string; createdAt: string; authorUserId: string }>;
};
const transitions: Record<string, string[]> = {
  submitted: ["under_review", "rejected"],
  under_review: ["shortlisted", "rejected"],
  shortlisted: ["interview", "selected", "rejected"],
  interview: ["selected", "rejected"],
  selected: [],
  rejected: [],
  withdrawn: [],
};
const statusNames: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  interview: "Interview",
  selected: "Selected",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

function valueText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join("; ");
  if (value && typeof value === "object") return Object.values(value as Record<string, unknown>).map(valueText).filter(Boolean).join(" · ");
  return "";
}

export default function EmployerApplicationsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [messages, setMessages] = useState<Record<number, string>>({});
  const queryKey = ["/api/employer/opportunities", id, "applications"];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await fetch(`/api/employer/opportunities/${encodeURIComponent(id)}/applications`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load applications");
      return response.json() as Promise<{ applications: Application[] }>;
    },
    enabled: Boolean(id),
  });
  const invalidate = () => void queryClient.invalidateQueries({ queryKey });
  const statusMutation = useMutation({
    mutationFn: async ({ applicationId, status }: { applicationId: number; status: string }) => apiRequest("PATCH", `/api/employer/applications/${applicationId}/status`, { status, candidateMessage: messages[applicationId]?.trim() || null }),
    onSuccess: invalidate,
    onError: (error) => toast({ title: "Application stage was not updated", description: error instanceof Error ? error.message : "The transition may no longer be valid.", variant: "destructive" }),
  });
  const noteMutation = useMutation({
    mutationFn: async ({ applicationId, body }: { applicationId: number; body: string }) => apiRequest("POST", `/api/employer/applications/${applicationId}/notes`, { body }),
    onSuccess: (_response, variables) => {
      setNotes((current) => ({ ...current, [variables.applicationId]: "" }));
      invalidate();
      toast({ title: "Internal note saved" });
    },
    onError: (error) => toast({ title: "Note was not saved", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" }),
  });

  if (query.isLoading) return <main className="mx-auto max-w-5xl px-gutter py-12" role="status">Loading applications…</main>;
  if (query.isError) return <main className="mx-auto max-w-5xl space-y-4 px-gutter py-12"><p role="alert">Applications could not be loaded.</p><Button variant="outline" onClick={() => void query.refetch()}>Try again</Button></main>;
  const applications = query.data?.applications ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-gutter py-8">
      <header><Button variant="ghost" size="sm" asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button><p className="mt-3 text-sm font-semibold text-primary">Recruitment inbox</p><h1 className="mt-2 text-3xl font-semibold">Applications</h1><p className="mt-2 text-muted-foreground">Review only the profile sections each candidate selected and consented to share.</p></header>
      {applications.length === 0 ? <Card><CardContent className="py-10 text-center"><h2 className="font-semibold">No applications received</h2><p className="mt-2 text-sm text-muted-foreground">Applications appear here when candidates apply to this opportunity.</p></CardContent></Card> : applications.map((application) => (
        <Card key={application.id}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-3"><span>Application #{application.id}</span><span className="rounded-full border border-border px-3 py-1 text-sm">{statusNames[application.status] ?? application.status}</span></CardTitle>
            <CardDescription>Submitted {new Date(application.submittedAt).toLocaleString()} · Consent recorded {new Date(application.consentAt).toLocaleString()}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground">Shared sections: {application.sharedSections.join(", ")}</p>
            <section aria-label="Candidate-shared profile information" className="space-y-3">
              <h2 className="font-semibold">Candidate-shared profile</h2>
              <p className="text-sm text-muted-foreground">Profile claims are self-reported. “Evidence submitted · not reviewed” is not independent verification; private evidence references and credential identifiers are not included.</p>
              <dl className="grid gap-3 sm:grid-cols-2">{Object.entries(application.sharedProfile).map(([key, value]) => <div key={key} className="rounded-md border border-border p-3"><dt className="text-sm font-semibold capitalize">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</dt><dd className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{valueText(value) || "Not provided"}</dd></div>)}</dl>
            </section>
            {application.candidateMessage && <p className="rounded-md bg-muted p-3 text-sm"><strong>Candidate update:</strong> {application.candidateMessage}</p>}
            <section className="space-y-3 border-t border-border pt-4" aria-label="Internal recruitment notes">
              <h2 className="font-semibold">Internal notes <span className="text-sm font-normal text-muted-foreground">(visible only to authorized organization members)</span></h2>
              {application.internalNotes.map((note) => <div key={note.id} className="rounded-md bg-muted p-3"><p className="whitespace-pre-wrap text-sm">{note.body}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(note.createdAt).toLocaleString()}</p></div>)}
              <form className="space-y-2" onSubmit={(event: FormEvent) => { event.preventDefault(); const body = notes[application.id]?.trim(); if (body) noteMutation.mutate({ applicationId: application.id, body }); }}>
                <Label htmlFor={`note-${application.id}`}>Add internal note</Label>
                <Textarea id={`note-${application.id}`} value={notes[application.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} maxLength={2000} rows={3} />
                <Button type="submit" variant="outline" disabled={!notes[application.id]?.trim() || noteMutation.isPending}>Save internal note</Button>
              </form>
            </section>
            {(transitions[application.status] ?? []).length > 0 && (
              <section className="space-y-3 border-t border-border pt-4">
                <h2 className="font-semibold">Recruitment stage</h2>
                <div className="space-y-2"><Label htmlFor={`message-${application.id}`}>Optional candidate-facing update</Label><Input id={`message-${application.id}`} value={messages[application.id] ?? ""} onChange={(event) => setMessages((current) => ({ ...current, [application.id]: event.target.value }))} maxLength={500} placeholder="A brief status update" /></div>
                <div className="flex flex-wrap gap-2">{transitions[application.status].map((status) => <Button key={status} size="sm" variant={status === "rejected" ? "destructive" : "default"} disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ applicationId: application.id, status })}>{statusNames[status]}</Button>)}</div>
              </section>
            )}
          </CardContent>
        </Card>
      ))}
    </main>
  );
}
