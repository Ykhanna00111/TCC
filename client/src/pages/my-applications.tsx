import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  statusUpdatedAt: string;
  consentAt: string;
  retentionExpiresAt: string;
  withdrawnAt: string | null;
};

const statusNames: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  interview: "Interview",
  selected: "Selected",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

function displayValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        return Object.values(item as Record<string, unknown>).filter((field) => typeof field === "string").join(" · ");
      }
      return "";
    }).filter(Boolean).join("; ");
  }
  return "";
}

export default function MyApplicationsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({
    queryKey: ["/api/applications/me"],
    queryFn: async () => {
      const response = await fetch("/api/applications/me", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load applications");
      return response.json() as Promise<{ applications: Application[] }>;
    },
  });
  const withdrawMutation = useMutation({
    mutationFn: async (id: number) => apiRequest("POST", `/api/applications/${id}/withdraw`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["/api/applications/me"] });
      toast({ title: "Application withdrawn" });
    },
    onError: (error) => toast({ title: "Application could not be withdrawn", description: error instanceof Error ? error.message : "Try again later.", variant: "destructive" }),
  });

  if (query.isLoading) return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Loading your applications…</main>;
  if (query.isError) return <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12"><p role="alert">Your applications could not be loaded.</p><Button variant="outline" onClick={() => void query.refetch()}>Try again</Button></main>;
  const applications = query.data?.applications ?? [];

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-gutter py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-primary">Candidate workspace</p><h1 className="mt-2 text-3xl font-semibold">My applications</h1><p className="mt-2 text-muted-foreground">Track recruitment status and the information you chose to share.</p></div>
        <Button variant="outline" asChild><Link href="/jobs">Find opportunities</Link></Button>
      </header>
      {applications.length === 0 ? (
        <Card><CardContent className="py-10 text-center"><h2 className="font-semibold">No applications yet</h2><p className="mt-2 text-sm text-muted-foreground">Your submitted applications will appear here.</p><Button className="mt-4" asChild><Link href="/jobs">Browse opportunities</Link></Button></CardContent></Card>
      ) : applications.map((application) => {
        const canWithdraw = ["submitted", "under_review", "shortlisted", "interview"].includes(application.status);
        return <Card key={application.id}>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><CardTitle><Link className="hover:underline" href={`/jobs/${application.opportunityId}`}>{application.opportunityTitle}</Link></CardTitle><CardDescription className="mt-1">{application.organizationName}</CardDescription></div>
              <span className="rounded-full border border-border px-3 py-1 text-sm font-medium">{statusNames[application.status] ?? application.status}</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Submitted</dt><dd>{new Date(application.submittedAt).toLocaleString()}</dd></div>
              <div><dt className="text-muted-foreground">Status updated</dt><dd>{new Date(application.statusUpdatedAt).toLocaleString()}</dd></div>
              <div><dt className="text-muted-foreground">Consent recorded</dt><dd>{new Date(application.consentAt).toLocaleString()}</dd></div>
              <div><dt className="text-muted-foreground">Application data retained until</dt><dd>{new Date(application.retentionExpiresAt).toLocaleDateString()}</dd></div>
              <div><dt className="text-muted-foreground">Shared profile sections</dt><dd>{application.sharedSections.join(", ")}</dd></div>
            </dl>
            {application.candidateMessage && <p className="rounded-md bg-muted p-3 text-sm">{application.candidateMessage}</p>}
            <details className="rounded-md border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">View the information shared</summary>
              <dl className="mt-3 space-y-2 text-sm">
                {Object.entries(application.sharedProfile).map(([key, value]) => <div key={key}><dt className="font-medium capitalize">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</dt><dd className="mt-1 whitespace-pre-wrap text-muted-foreground">{displayValue(value)}</dd></div>)}
              </dl>
            </details>
            {canWithdraw && <Button variant="outline" disabled={withdrawMutation.isPending} onClick={() => withdrawMutation.mutate(application.id)}>Withdraw application</Button>}
          </CardContent>
        </Card>;
      })}
    </main>
  );
}
