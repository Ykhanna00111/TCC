import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, MapPin, Users, Trophy } from "lucide-react";
import type { Event } from "@shared/schema";

export default function EventsSection() {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const { data: events = [], isLoading } = useQuery<Event[]>({
    queryKey: ["/api/events", filter !== "all" ? { type: filter } : {}],
    enabled: true,
  });

  const displayedEvents = showAll ? events : events.slice(0, 4);

  const filterButtons = [
    { key: "all", label: "All Events" },
    { key: "hackathon", label: "Hackathons" },
    { key: "ctf", label: "CTFs" },
    { key: "bug-bounty", label: "Bug Bounties" },
    { key: "conference", label: "Conferences" },
    { key: "webinar", label: "Webinars" },
  ];

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case "ctf":
        return "bg-red-500 text-white";
      case "hackathon":
        return "bg-blue-500 text-white";
      case "conference":
        return "bg-purple-500 text-white";
      case "bug-bounty":
        return "bg-orange-500 text-white";
      default:
        return "bg-green-400 text-black";
    }
  };

  if (isLoading) {
    return (
      <section id="events" className="py-20 cyber-secondary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">
              Upcoming <span className="matrix-glow">Events</span>
            </h2>
            <p className="text-xl cyber-muted max-w-2xl mx-auto">
              Hackathons, CTFs, Bug Bounties, and Conferences
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-8">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="cyber-dark cyber-border rounded-xl overflow-hidden animate-pulse">
                <div className="h-48 bg-gray-700"></div>
                <div className="p-6">
                  <div className="h-6 bg-gray-700 rounded mb-4"></div>
                  <div className="h-4 bg-gray-700 rounded mb-2"></div>
                  <div className="h-4 bg-gray-700 rounded w-2/3"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="events" className="py-20 cyber-secondary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-4">
            Upcoming <span className="matrix-glow">Events</span>
          </h2>
          <p className="text-xl cyber-muted max-w-2xl mx-auto">
            Hackathons, CTFs, Bug Bounties, and Conferences
          </p>
        </div>

        {/* Event Categories */}
        <div className="flex flex-wrap justify-center gap-4 mb-12">
          {filterButtons.map((button) => (
            <Button
              key={button.key}
              onClick={() => setFilter(button.key)}
              className={
                filter === button.key
                  ? "cyber-green-bg text-black px-6 py-2 rounded-full font-semibold"
                  : "border cyber-border cyber-muted px-6 py-2 rounded-full hover:border-green-400 hover:text-green-400 transition-all duration-200"
              }
              variant={filter === button.key ? "default" : "outline"}
            >
              {button.label}
            </Button>
          ))}
        </div>

        {/* Events Grid */}
        <div className="grid lg:grid-cols-2 gap-8">
          {displayedEvents.length === 0 ? (
            <div className="col-span-full text-center py-12">
              <p className="text-xl cyber-muted">No events found for the selected filter.</p>
            </div>
          ) : (
            displayedEvents.map((event) => (
              <Card key={event.id} className="cyber-dark cyber-border overflow-hidden hover:border-green-400 transition-all duration-200 hover:shadow-lg hover:shadow-green-400/10">
                {event.imageUrl ? (
                  <img src={event.imageUrl} alt={event.title} className="w-full h-48 object-cover" />
                ) : (
                  <div className="w-full h-48 bg-gradient-to-br from-green-400/20 to-blue-600/20 flex items-center justify-center">
                    <div className="text-4xl cyber-green">🎯</div>
                  </div>
                )}
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-3">
                    <Badge className={getEventTypeColor(event.type)}>
                      {event.type.toUpperCase()}
                    </Badge>
                    {event.prizePool && (
                      <span className="cyber-green font-semibold">
                        <Trophy className="w-4 h-4 inline mr-1" />
                        {event.prizePool}
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{event.title}</h3>
                  <p className="cyber-muted mb-4">{event.description}</p>
                  <div className="flex items-center justify-between text-sm cyber-muted mb-4">
                    <span>
                      <Calendar className="w-4 h-4 inline mr-2" />
                      {new Date(event.startDate).toLocaleDateString()} - {new Date(event.endDate).toLocaleDateString()}
                    </span>
                    {event.location && (
                      <span>
                        <MapPin className="w-4 h-4 inline mr-2" />
                        {event.location}
                      </span>
                    )}
                  </div>
                  {event.participantCount && (
                    <div className="flex items-center cyber-muted text-sm mb-4">
                      <Users className="w-4 h-4 mr-2" />
                      {event.participantCount}+ participants
                    </div>
                  )}
                  <Button className="w-full cyber-green-bg text-black py-3 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200">
                    {event.type === "bug-bounty" ? "Start Hunting" : "Register Now"}
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="text-center mt-12">
          <Button 
            onClick={() => setShowAll(!showAll)}
            variant="outline"
            className="border-green-400 text-green-400 px-8 py-3 rounded-lg font-semibold hover:bg-green-400 hover:text-black transition-all duration-200"
          >
            {showAll ? "Show Less" : `View All Events (${events.length}+)`}
          </Button>
        </div>
      </div>
    </section>
  );
}
