import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";

function readInvitationToken(): string {
  if (typeof window === "undefined") return "";
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  return token;
}

export default function OrganizationInvitationAcceptancePage() {
  const { user, isLoading } = useAuth();
  const [token] = useState(readInvitationToken);
  const [resultMessage, setResultMessage] = useState("");

  const respondMutation = useMutation({
    mutationFn: async (action: "accept" | "decline") => {
      const response = await apiRequest(
        "POST",
        `/api/organization-invitations/${action}`,
        { token },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => undefined);
        throw new Error(body?.message || "This invitation is no longer available.");
      }
      return action;
    },
    onSuccess: (action) => {
      setResultMessage(action === "accept"
        ? "Invitation accepted. Your organization access is now active."
        : "Invitation declined.");
    },
  });

  if (isLoading) {
    return <main className="mx-auto max-w-xl px-gutter py-12" role="status">Checking your sign-in…</main>;
  }

  return (
    <main className="mx-auto max-w-xl px-gutter py-12">
      <Card>
        <CardHeader>
          <CardTitle>Organization invitation</CardTitle>
          <CardDescription>Invitation links are single-use, expire after seven days, and are bound to the invited account email.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!user ? (
            <>
              <p>Sign in using the email address that received the invitation, then reopen the invitation email.</p>
              <Button asChild><Link href="/login">Sign in</Link></Button>
            </>
          ) : !token ? (
            <p role="alert">This invitation link is missing or invalid. Ask an organization owner or administrator to reissue it.</p>
          ) : resultMessage ? (
            <>
              <p role="status">{resultMessage}</p>
              <Button asChild><Link href="/employer/dashboard">Open employer workspace</Link></Button>
            </>
          ) : (
            <>
              <p>Review the invitation and choose whether to join the organization. Your signed-in email must match the invited address.</p>
              {respondMutation.error && <p role="alert" className="text-sm text-destructive">{respondMutation.error.message}</p>}
              <div className="flex flex-wrap gap-3">
                <Button disabled={respondMutation.isPending} onClick={() => respondMutation.mutate("accept")}>Accept invitation</Button>
                <Button variant="outline" disabled={respondMutation.isPending} onClick={() => respondMutation.mutate("decline")}>Decline</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
