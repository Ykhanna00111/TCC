import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CalendarDays, MapPin, Search } from "lucide-react";
import type { Event as CyberEvent } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type PublicEvent = Omit<CyberEvent, "organizationId"> & { organizationName: string | null };

function formatEventDate(value: Date | string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date to be announced"
    : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function getEventTiming(event: Pick<PublicEvent, "startDate" | "endDate">, now: number) {
  const start = new Date(event.startDate).getTime();
  const end = new Date(event.endDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "unscheduled";
  return start > now ? "upcoming" : end >= now ? "ongoing" : "completed";
}

export default function EventsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const { data: events, isLoading, isError, refetch } = useQuery<PublicEvent[]>({
    queryKey: ["/api/events"],
  });

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const search = searchTerm.trim().toLocaleLowerCase();
    return (events ?? []).filter((event) => {
      if (event.status !== "approved" || !event.isActive) return false;
      const status = getEventTiming(event, now);
      const matchesSearch = !search || [event.title, event.description, event.location ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(search));
      return matchesSearch
        && (typeFilter === "all" || event.type === typeFilter)
        && (statusFilter === "all" || status === statusFilter);
    });
  }, [events, searchTerm, typeFilter, statusFilter]);

  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Community and events</p>
        <h1 className="text-page-title">Cybersecurity events</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Browse active, approved public listings. Event details link to organizer-provided
          registration destinations when they are available.
        </p>
      </header>

      <section aria-label="Filter events" className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="event-search">Search events</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="event-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Title, details, location" className="pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="event-type">Event type</Label>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger id="event-type"><SelectValue placeholder="All types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="ctf">CTF</SelectItem>
              <SelectItem value="conference">Conference</SelectItem>
              <SelectItem value="hackathon">Hackathon</SelectItem>
              <SelectItem value="bug-bounty">Bug bounty</SelectItem>
              <SelectItem value="workshop">Workshop</SelectItem>
              <SelectItem value="webinar">Webinar</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="event-status">Timing</Label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger id="event-status"><SelectValue placeholder="All events" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All events</SelectItem>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="ongoing">Ongoing</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading events">
          {[0, 1, 2].map((item) => <div key={item} className="h-56 animate-pulse rounded-lg border border-border bg-muted" />)}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <p role="alert" className="text-muted-foreground">Events could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : filteredEvents.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <CalendarDays className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-semibold">No public events found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {searchTerm || typeFilter !== "all" || statusFilter !== "all"
                ? "Try changing the search or filters."
                : "There are no active public event listings right now."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredEvents.map((event) => {
            const timing = getEventTiming(event, Date.now());
            const timingLabel = timing === "unscheduled"
              ? "Date pending"
              : `${timing.charAt(0).toUpperCase()}${timing.slice(1)}`;
            return (
              <li key={event.id}>
                <Card className="h-full transition-colors hover:border-primary/60">
                  <CardHeader>
                    <div className="mb-2 flex flex-wrap gap-2">
                      <Badge variant="secondary">{event.type}</Badge>
                      <Badge variant="outline">{timingLabel}</Badge>
                    </div>
                    <CardTitle className="text-lg">{event.title}</CardTitle>
                    <CardDescription className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {event.location || "Location not specified"}
                    </CardDescription>
                    {event.organizationName && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        Organization attribution: {event.organizationName}. This is not an endorsement.
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <p className="text-sm text-muted-foreground">
                      {formatEventDate(event.startDate)} – {formatEventDate(event.endDate)}
                    </p>
                    <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{event.description}</p>
                    <Button className="mt-auto w-full" variant="outline" asChild>
                      <Link href={`/events/${event.id}`}>View event details</Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
