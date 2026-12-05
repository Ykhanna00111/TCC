import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  organizationContributionAccess,
  organizationContributionDestinations,
} from "@/lib/organization-workspace-navigation";

type OrganizationEvent = {
  id: number;
  title: string;
  startDate: string;
  status: string;
  isActive: boolean;
};

type OrganizationContent = {
  id: number;
  title: string;
  status: string;
  isPublished: boolean;
  createdAt: string | null;
};

type ListResponse<T, K extends string> = Record<K, T[]> & { hasMore: boolean };

async function loadList<T, K extends string>(url: string, key: K): Promise<ListResponse<T, K>> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("Unable to load organization contributions.");
  const result = await response.json() as Record<string, unknown>;
  const items = result[key];
  if (!Array.isArray(items) || typeof result.hasMore !== "boolean") {
    throw new Error("Organization contributions response was invalid.");
  }
  return { [key]: items as T[], hasMore: result.hasMore } as ListResponse<T, K>;
}

export default function OrganizationContributionsPanel({
  organizationId,
  canManageEvents,
  canManageContent,
}: {
  organizationId: string;
  canManageEvents: boolean;
  canManageContent: boolean;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const baseUrl = `/api/employer/organizations/${encodeURIComponent(organizationId)}`;
  const sectionAccess = organizationContributionAccess(canManageEvents, canManageContent);
  const destinations = organizationContributionDestinations(organizationId);

  const eventsQuery = useQuery({
    queryKey: [baseUrl, "events"],
    queryFn: () => loadList<OrganizationEvent, "events">(`${baseUrl}/events`, "events"),
    enabled: sectionAccess.events,
  });
  const contentQuery = useQuery({
    queryKey: [baseUrl, "content"],
    queryFn: () => loadList<OrganizationContent, "content">(`${baseUrl}/content`, "content"),
    enabled: sectionAccess.content,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [baseUrl, "events"] }),
      queryClient.invalidateQueries({ queryKey: [baseUrl, "content"] }),
    ]);
  };

  const archiveEvent = useMutation({
    mutationFn: (eventId: number) => apiRequest("DELETE", `${baseUrl}/events/${eventId}`),
    onSuccess: async () => {
      await refresh();
      toast({ title: "Event archived" });
    },
    onError: (error) => toast({
      title: "Event was not archived",
      description: error instanceof Error ? error.message : "Try again.",
      variant: "destructive",
    }),
  });

  const updatePublication = useMutation({
    mutationFn: ({ contentId, published }: { contentId: number; published: boolean }) =>
      apiRequest("PATCH", `${baseUrl}/content/${contentId}/publication`, { published }),
    onSuccess: async () => {
      await refresh();
      toast({ title: "Publication setting updated" });
    },
    onError: (error) => toast({
      title: "Publication setting was not updated",
      description: error instanceof Error ? error.message : "Try again.",
      variant: "destructive",
    }),
  });

  const unpublishContent = useMutation({
    mutationFn: (contentId: number) => apiRequest("DELETE", `${baseUrl}/content/${contentId}`),
    onSuccess: async () => {
      await refresh();
      toast({ title: "Content unpublished" });
    },
    onError: (error) => toast({
      title: "Content was not unpublished",
      description: error instanceof Error ? error.message : "Try again.",
      variant: "destructive",
    }),
  });

  const eventItems = eventsQuery.data?.events ?? [];
  const contentItems = contentQuery.data?.content ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Organization contributions</CardTitle>
        <p className="text-sm text-muted-foreground">
          Individuals remain the event organizers and content authors. New and edited resources
          require platform moderation; only you can edit or publish content that you authored.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {sectionAccess.events && (
          <section aria-labelledby="organization-events-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="organization-events-heading" className="font-medium">Events</h2>
              <Button variant="outline" asChild>
                <Link href={destinations.createEvent}>
                  Create event
                </Link>
              </Button>
            </div>
            {eventsQuery.isLoading ? <p role="status">Loading organization events…</p> : null}
            {eventsQuery.isError ? <p role="alert">Organization events could not be loaded.</p> : null}
            {!eventsQuery.isLoading && !eventsQuery.isError && eventItems.length === 0
              ? <p className="text-sm text-muted-foreground">No organization events yet.</p>
              : null}
            <ul className="space-y-3">
              {eventItems.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(event.startDate).toLocaleString()} · {event.status} · {event.isActive ? "Active" : "Archived"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={destinations.editEvent(event.id)}>
                        Edit
                      </Link>
                    </Button>
                    {event.isActive && (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={archiveEvent.isPending}
                        onClick={() => archiveEvent.mutate(event.id)}
                      >
                        Archive
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {eventsQuery.data?.hasMore && (
              <p className="text-sm text-muted-foreground">Showing the 50 most recently created events.</p>
            )}
          </section>
        )}

        {sectionAccess.content && (
          <section aria-labelledby="organization-content-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="organization-content-heading" className="font-medium">Your organization-attributed content</h2>
              <Button variant="outline" asChild>
                <Link href={destinations.createContent}>
                  Create content
                </Link>
              </Button>
            </div>
            {contentQuery.isLoading ? <p role="status">Loading your organization content…</p> : null}
            {contentQuery.isError ? <p role="alert">Your organization content could not be loaded.</p> : null}
            {!contentQuery.isLoading && !contentQuery.isError && contentItems.length === 0
              ? <p className="text-sm text-muted-foreground">No organization-attributed content authored by you yet.</p>
              : null}
            <ul className="space-y-3">
              {contentItems.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                  <div>
                    <p className="font-medium">{item.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.status}{item.isPublished ? " · Published" : " · Unpublished"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={destinations.editContent(item.id)}>
                        Edit
                      </Link>
                    </Button>
                    {item.status === "approved" && !item.isPublished && (
                      <Button
                        size="sm"
                        disabled={updatePublication.isPending}
                        onClick={() => updatePublication.mutate({ contentId: item.id, published: true })}
                      >
                        Publish
                      </Button>
                    )}
                    {item.isPublished && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={unpublishContent.isPending}
                        onClick={() => unpublishContent.mutate(item.id)}
                      >
                        Unpublish
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {contentQuery.data?.hasMore && (
              <p className="text-sm text-muted-foreground">Showing the 50 most recently created items you authored.</p>
            )}
          </section>
        )}
      </CardContent>
    </Card>
  );
}
