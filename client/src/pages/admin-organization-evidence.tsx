import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { organizationEvidenceSubmissionStatuses } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type EvidenceStatus = typeof organizationEvidenceSubmissionStatuses[number];
type EvidenceRecord = {
  id: string;
  organizationId: string;
  organizationName: string;
  evidenceType: string;
  issuer: string;
  referenceCode: string | null;
  referenceUrl: string | null;
  expiresAt: string | null;
  status: EvidenceStatus;
  reviewNotes: string | null;
  submittedAt: string;
};

const reviewActions: Partial<Record<EvidenceStatus, Array<{ status: EvidenceStatus; label: string }>>> = {
  submitted: [
    { status: "under_review", label: "Start review" },
    { status: "more_information_requested", label: "Request information" },
    { status: "verified", label: "Verify" },
    { status: "rejected", label: "Reject" },
  ],
  under_review: [
    { status: "more_information_requested", label: "Request information" },
    { status: "verified", label: "Verify" },
    { status: "rejected", label: "Reject" },
  ],
  more_information_requested: [
    { status: "under_review", label: "Resume review" },
    { status: "verified", label: "Verify" },
    { status: "rejected", label: "Reject" },
  ],
  verified: [{ status: "expired", label: "Mark expired" }],
};

const filterStatuses = organizationEvidenceSubmissionStatuses.filter((status) => status !== "superseded");

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminOrganizationEvidencePage() {
  const [status, setStatus] = useState<EvidenceStatus | "all">("submitted");
  const [page, setPage] = useState(1);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const queryKey = ["/api/admin/organization-evidence", status, page];

  const evidenceQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (status !== "all") params.set("status", status);
      const response = await fetch(`/api/admin/organization-evidence?${params}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load evidence submissions.");
      return response.json() as Promise<{
        evidence: EvidenceRecord[];
        hasMore: boolean;
        page: number;
        limit: number;
      }>;
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ evidenceId, nextStatus }: { evidenceId: string; nextStatus: EvidenceStatus }) => {
      const response = await apiRequest(
        "PATCH",
        `/api/admin/organization-evidence/${encodeURIComponent(evidenceId)}/review`,
        { status: nextStatus, reviewNotes: reviewNotes[evidenceId] ?? "" },
      );
      return response.json();
    },
    onSuccess: async (_result, { evidenceId }) => {
      setReviewNotes((current) => ({ ...current, [evidenceId]: "" }));
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/organization-evidence"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      toast({ title: "Evidence decision saved", description: "The organization status now reflects the review decision." });
    },
    onError: (error) => toast({
      title: "Evidence decision was not saved",
      description: error instanceof Error ? error.message : "The submission may have changed; reload and retry.",
      variant: "destructive",
    }),
  });

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-gutter py-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-primary">Platform administration</p>
        <h1 className="text-3xl font-semibold">Organization evidence review</h1>
        <p className="text-muted-foreground">
          Review submitted references independently. Organization members cannot review their own organization.
        </p>
      </header>

      <div className="max-w-sm space-y-2">
        <label htmlFor="evidence-status-filter" className="text-sm font-medium">Filter by review state</label>
        <select
          id="evidence-status-filter"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as EvidenceStatus | "all");
            setPage(1);
          }}
        >
          <option value="all">All states</option>
          {filterStatuses.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
        </select>
      </div>

      {evidenceQuery.isLoading ? (
        <p role="status">Loading evidence submissions…</p>
      ) : evidenceQuery.isError ? (
        <Card><CardContent className="space-y-3 p-6">
          <p role="alert" className="text-destructive">The evidence review queue could not be loaded.</p>
          <Button variant="outline" onClick={() => void evidenceQuery.refetch()}>Try again</Button>
        </CardContent></Card>
      ) : evidenceQuery.data?.evidence.length ? (
        <>
          <ul className="space-y-4">
            {evidenceQuery.data.evidence.map((record) => (
              <li key={record.id}>
                <Card>
                  <CardHeader>
                    <CardTitle>{record.organizationName}</CardTitle>
                    <CardDescription>
                      {record.status.replaceAll("_", " ")} · Submitted {formatDate(record.submittedAt)} · {record.evidenceType.replaceAll("_", " ")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      <div><dt className="font-medium">Issuer</dt><dd className="text-muted-foreground">{record.issuer}</dd></div>
                      {record.referenceCode && <div><dt className="font-medium">Reference code</dt><dd className="break-all text-muted-foreground">{record.referenceCode}</dd></div>}
                      {record.expiresAt && <div><dt className="font-medium">Evidence expiry</dt><dd className="text-muted-foreground">{formatDate(record.expiresAt)}</dd></div>}
                    </dl>
                    {record.referenceUrl && (
                      <a className="break-all text-sm text-primary underline" href={record.referenceUrl} target="_blank" rel="noopener noreferrer">
                        Open submitted HTTPS reference
                      </a>
                    )}
                    {record.reviewNotes && <p className="whitespace-pre-wrap text-sm">Previous note: {record.reviewNotes}</p>}
                    {(reviewActions[record.status] ?? []).length > 0 && (
                      <div className="space-y-3 border-t pt-4">
                        <label htmlFor={`review-notes-${record.id}`} className="text-sm font-medium">Review note</label>
                        <Textarea
                          id={`review-notes-${record.id}`}
                          value={reviewNotes[record.id] ?? ""}
                          onChange={(event) => setReviewNotes((current) => ({
                            ...current,
                            [record.id]: event.target.value,
                          }))}
                          maxLength={1000}
                          rows={3}
                          placeholder="Explain any request for information or rejection. Do not include personal or sensitive data."
                        />
                        <div className="flex flex-wrap gap-2">
                          {(reviewActions[record.status] ?? []).map((action) => (
                            <Button
                              key={action.status}
                              type="button"
                              variant={action.status === "rejected" ? "destructive" : "default"}
                              disabled={reviewMutation.isPending}
                              onClick={() => reviewMutation.mutate({
                                evidenceId: record.id,
                                nextStatus: action.status,
                              })}
                            >
                              {action.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
            <p className="text-sm text-muted-foreground">Page {page}</p>
            <Button variant="outline" disabled={!evidenceQuery.data.hasMore} onClick={() => setPage((current) => current + 1)}>Next</Button>
          </div>
        </>
      ) : (
        <Card><CardContent className="p-6 text-muted-foreground">No evidence submissions match this filter.</CardContent></Card>
      )}
    </main>
  );
}
