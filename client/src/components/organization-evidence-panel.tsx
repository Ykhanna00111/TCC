import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  organizationEvidenceSubmissionSchema,
  organizationEvidenceTypes,
} from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type EvidenceRecord = {
  id: string;
  evidenceType: string;
  issuer: string;
  referenceCode: string | null;
  referenceUrl: string | null;
  expiresAt: string | null;
  status: string;
  reviewNotes: string | null;
  submittedAt: string;
};

const evidenceTypeLabels: Record<typeof organizationEvidenceTypes[number], string> = {
  business_registration: "Business registration",
  nonprofit_registration: "Nonprofit registration",
  government_registration: "Government registration",
  education_affiliation: "Education affiliation",
  other: "Other",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}

export default function OrganizationEvidencePanel({ organizationId }: { organizationId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [evidenceType, setEvidenceType] = useState<typeof organizationEvidenceTypes[number]>("business_registration");
  const [issuer, setIssuer] = useState("");
  const [referenceCode, setReferenceCode] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [validationMessage, setValidationMessage] = useState("");

  const evidenceQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "evidence"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/evidence`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unable to load organization evidence.");
      return response.json() as Promise<{ evidence: EvidenceRecord[]; hasMore: boolean }>;
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (input: {
      evidenceType: typeof organizationEvidenceTypes[number];
      issuer: string;
      referenceCode: string | null;
      referenceUrl: string | null;
      expiresAt: string | null;
    }) => {
      const response = await apiRequest(
        "POST",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/evidence`,
        input,
      );
      return response.json() as Promise<{ evidence: EvidenceRecord }>;
    },
    onSuccess: async () => {
      setIssuer("");
      setReferenceCode("");
      setReferenceUrl("");
      setExpiresAt("");
      setValidationMessage("");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["/api/employer/organizations", organizationId, "evidence"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["/api/employer/organizations", organizationId, "profile"],
        }),
        queryClient.invalidateQueries({ queryKey: ["/api/employer/organizations"] }),
      ]);
      toast({
        title: "Evidence submitted",
        description: "Submission is not verification; a platform reviewer must make a separate decision.",
      });
    },
    onError: (error) => toast({
      title: "Evidence was not submitted",
      description: error instanceof Error ? error.message : "Check the details and try again.",
      variant: "destructive",
    }),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = organizationEvidenceSubmissionSchema.safeParse({
      evidenceType,
      issuer,
      referenceCode,
      referenceUrl,
      expiresAt: expiresAt ? `${expiresAt}T23:59:59.999Z` : null,
    });
    if (!parsed.success) {
      setValidationMessage(parsed.error.issues[0]?.message ?? "Check the evidence details.");
      return;
    }
    setValidationMessage("");
    submitMutation.mutate({
      evidenceType: parsed.data.evidenceType,
      issuer: parsed.data.issuer,
      referenceCode: parsed.data.referenceCode ?? null,
      referenceUrl: parsed.data.referenceUrl ?? null,
      expiresAt: parsed.data.expiresAt ?? null,
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organization evidence</CardTitle>
        <CardDescription>
          Submit a reference for platform review. Submitting evidence does not verify the organization.
          Do not submit passwords, identity documents, or other sensitive personal data.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit} noValidate>
          <div className="space-y-2">
            <Label htmlFor="evidence-type">Evidence type</Label>
            <select
              id="evidence-type"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={evidenceType}
              onChange={(event) => setEvidenceType(event.target.value as typeof evidenceType)}
            >
              {organizationEvidenceTypes.map((type) => (
                <option key={type} value={type}>{evidenceTypeLabels[type]}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="evidence-issuer">Issuing organization or authority</Label>
            <Input id="evidence-issuer" value={issuer} onChange={(event) => setIssuer(event.target.value)} minLength={2} maxLength={160} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="evidence-reference-code">Reference code (optional)</Label>
            <Input id="evidence-reference-code" value={referenceCode} onChange={(event) => setReferenceCode(event.target.value)} maxLength={160} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="evidence-reference-url">Public HTTPS reference URL (optional)</Label>
            <Input id="evidence-reference-url" type="url" value={referenceUrl} onChange={(event) => setReferenceUrl(event.target.value)} maxLength={2048} placeholder="https://example.org/registry" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="evidence-expiry">Evidence expiry (optional)</Label>
            <Input id="evidence-expiry" type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
          </div>
          {validationMessage && <p className="text-sm text-destructive sm:col-span-2" role="alert">{validationMessage}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={submitMutation.isPending}>
              {submitMutation.isPending ? "Submitting…" : "Submit evidence for review"}
            </Button>
          </div>
        </form>

        <section className="space-y-3" aria-labelledby="evidence-history-heading">
          <h3 id="evidence-history-heading" className="font-semibold">Submission history</h3>
          {evidenceQuery.isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">Loading evidence history…</p>
          ) : evidenceQuery.isError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">Evidence history could not be loaded.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void evidenceQuery.refetch()}>Try again</Button>
            </div>
          ) : evidenceQuery.data?.evidence.length ? (
            <ul className="space-y-3">
              {evidenceQuery.data.evidence.map((record) => (
                <li key={record.id} className="rounded-md border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium">{evidenceTypeLabels[record.evidenceType as typeof organizationEvidenceTypes[number]] ?? "Evidence"} · {record.issuer}</p>
                    <span className="rounded-full border px-2 py-1 text-xs">{record.status.replaceAll("_", " ")}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">Submitted {formatDate(record.submittedAt)}</p>
                  {record.referenceCode && <p className="mt-1 break-words text-sm">Reference: {record.referenceCode}</p>}
                  {record.referenceUrl && <a className="mt-1 block break-all text-sm text-primary underline" href={record.referenceUrl} target="_blank" rel="noopener noreferrer">Open evidence reference</a>}
                  {record.expiresAt && <p className="mt-1 text-sm text-muted-foreground">Expires {formatDate(record.expiresAt)}</p>}
                  {record.reviewNotes && <p className="mt-2 whitespace-pre-wrap text-sm">Reviewer note: {record.reviewNotes}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No evidence has been submitted.</p>
          )}
          {evidenceQuery.data?.hasMore && (
            <p className="text-sm text-muted-foreground">Showing the 50 most recent submissions.</p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
