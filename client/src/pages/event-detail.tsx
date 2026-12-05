import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Calendar, MapPin, Clock, Trophy } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";
import type { Event as CyberEvent } from "@shared/schema";
import { getSafeExternalUrl } from "@/lib/safe-url";

type PublicEvent = Omit<CyberEvent, "organizationId"> & { organizationName: string | null };

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();

  const { data: event, isLoading, isError, refetch } = useQuery<PublicEvent>({
    queryKey: ['/api/events', id],
    queryFn: async () => {
      const response = await fetch(`/api/events/${id}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch event");
      return response.json();
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
            <p className="text-gray-400 mt-2">Loading event details...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-gutter py-section flex-1">
          <Card className="bg-card border-border">
            <CardContent className="flex flex-col items-start gap-4 py-8">
              <p role="alert" className="text-muted-foreground">Event details could not be loaded.</p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
                <Button variant="link" asChild><Link href="/events">Back to events</Link></Button>
              </div>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4">Event Not Found</h1>
            <p className="text-gray-400 mb-6">The event you're looking for doesn't exist.</p>
            <Button asChild>
              <Link href="/events">Back to Events</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const e = event;
  const safeRegistrationUrl = getSafeExternalUrl(e.registrationUrl);
  const isUpcoming = new Date(e.startDate) > new Date();
  const isOngoing = new Date(e.startDate) <= new Date() && new Date(e.endDate) >= new Date();
  const durationDays = Math.ceil((new Date(e.endDate).getTime() - new Date(e.startDate).getTime()) / (1000 * 60 * 60 * 24));

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Button variant="ghost" className="text-gray-400 hover:text-white mb-6" asChild>
          <Link href="/events">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Events
          </Link>
        </Button>

        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <CardTitle className="text-white text-2xl mb-2">{e.title}</CardTitle>
                <p className="text-gray-400">{e.type} - {e.location}</p>
                {e.organizationName && (
                  <p className="mt-2 text-sm text-gray-400">
                    Organization attribution: {e.organizationName}. This is not an endorsement.
                  </p>
                )}
              </div>
              <Trophy className="w-8 h-8 text-yellow-400" />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center text-gray-300">
                <Calendar className="w-5 h-5 mr-3 text-green-400" />
                <span>{new Date(e.startDate).toLocaleDateString()} - {new Date(e.endDate).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center text-gray-300">
                <Clock className="w-5 h-5 mr-3 text-green-400" />
                <span>{durationDays} day{durationDays !== 1 ? 's' : ''}</span>
              </div>
              <div className="flex items-center text-gray-300">
                <MapPin className="w-5 h-5 mr-3 text-green-400" />
                <span>{e.location}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="text-purple-400 border-purple-400">{e.type}</Badge>
              {e.prizePool && (
                <Badge variant="outline" className="text-yellow-400 border-yellow-400">{e.prizePool} prize</Badge>
              )}
              {isUpcoming ? (
                <Badge className="bg-blue-500 text-white">Upcoming</Badge>
              ) : isOngoing ? (
                <Badge className="bg-red-500 text-white">Ongoing</Badge>
              ) : (
                <Badge variant="outline" className="text-gray-400 border-gray-400">Completed</Badge>
              )}
            </div>

            {e.imageUrl && (
              <div className="mb-6">
                <img src={e.imageUrl} alt={e.title} className="rounded-lg w-full max-h-96 object-cover border border-gray-700" />
              </div>
            )}

            <div>
              <h3 className="text-white font-semibold text-lg mb-3">Description</h3>
              <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">{e.description}</p>
            </div>

            {e.createdAt && (
              <div className="text-sm text-gray-500 pt-4 border-t border-gray-700">
                Published on {new Date(e.createdAt).toLocaleDateString()}
              </div>
            )}

            <div className="pt-4 flex flex-wrap gap-3">
              {isUpcoming && safeRegistrationUrl ? (
                <Button className="bg-green-600 hover:bg-green-700" asChild>
                  <a href={safeRegistrationUrl} target="_blank" rel="noopener noreferrer" data-testid="link-registration-url">
                    <Calendar className="w-4 h-4 mr-2" />
                    Register with organizer
                  </a>
                </Button>
              ) : isUpcoming ? (
                <p className="text-sm text-gray-400">
                  Registration details are not available in this listing.
                </p>
              ) : (
                <p className="text-sm text-gray-400">
                  {isOngoing ? "This event is in progress." : "This event has ended."}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
