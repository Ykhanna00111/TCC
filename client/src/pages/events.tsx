import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, MapPin, Clock, Users, Trophy } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import BackButton from "@/components/back-button";
import { useState } from "react";

export default function EventsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['/api/events'],
  });

  const filteredEvents = (events as any[]).filter(event => {
    const matchesSearch = event.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         event.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || event.type === typeFilter;
    const matchesStatus = statusFilter === "all" || 
                         (statusFilter === "upcoming" && new Date(event.startDate) > new Date()) ||
                         (statusFilter === "ongoing" && new Date(event.startDate) <= new Date() && new Date(event.endDate) >= new Date()) ||
                         (statusFilter === "completed" && new Date(event.endDate) < new Date());
    
    return matchesSearch && matchesType && matchesStatus;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading events...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="mb-8">
          <BackButton className="mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">Cybersecurity Events</h1>
          <p className="text-gray-400">Join CTFs, conferences, hackathons and more</p>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Input
            placeholder="Search events..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-gray-800 border-gray-700 text-white"
          />
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Event Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="ctf">CTF</SelectItem>
              <SelectItem value="conference">Conference</SelectItem>
              <SelectItem value="hackathon">Hackathon</SelectItem>
              <SelectItem value="bug-bounty">Bug Bounty</SelectItem>
              <SelectItem value="workshop">Workshop</SelectItem>
              <SelectItem value="webinar">Webinar</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Events</SelectItem>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="ongoing">Ongoing</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Button 
            variant="outline" 
            onClick={() => {
              setSearchTerm("");
              setTypeFilter("all");
              setStatusFilter("all");
            }}
            className="border-gray-700 text-gray-300 hover:bg-gray-800"
          >
            Clear Filters
          </Button>
        </div>

        {/* Events Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((event: any) => (
            <Card key={event.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-white text-lg">{event.title}</CardTitle>
                    <CardDescription className="text-gray-400 mt-1">
                      {event.type} • {event.location}
                    </CardDescription>
                  </div>
                  <Trophy className="w-6 h-6 text-yellow-400" />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-300 text-sm line-clamp-3">
                  {event.description}
                </p>

                <div className="space-y-2 text-sm text-gray-400">
                  <div className="flex items-center">
                    <Calendar className="w-4 h-4 mr-2" />
                    <span>{new Date(event.startDate).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center">
                    <Clock className="w-4 h-4 mr-2" />
                    <span>{Math.ceil((new Date(event.endDate).getTime() - new Date(event.startDate).getTime()) / (1000 * 60 * 60 * 24))} days</span>
                  </div>
                  <div className="flex items-center">
                    <MapPin className="w-4 h-4 mr-2" />
                    <span>{event.location}</span>
                  </div>
                  <div className="flex items-center">
                    <Users className="w-4 h-4 mr-2" />
                    <span>{event.participantCount} participants</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-purple-400 border-purple-400">
                    {event.type}
                  </Badge>
                  {event.prizePool && (
                    <Badge variant="outline" className="text-yellow-400 border-yellow-400">
                      {event.prizePool} prize
                    </Badge>
                  )}
                  {new Date(event.startDate) > new Date() ? (
                    <Badge className="bg-blue-500 text-white">
                      Upcoming
                    </Badge>
                  ) : new Date(event.startDate) <= new Date() && new Date(event.endDate) >= new Date() ? (
                    <Badge className="bg-red-500 text-white">
                      Ongoing
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-gray-400 border-gray-400">
                      Completed
                    </Badge>
                  )}
                </div>

                <div className="pt-2">
                  {new Date(event.startDate) > new Date() ? (
                    <Button 
                      className="w-full bg-green-600 hover:bg-green-700"
                      onClick={() => alert(`Event Details for: ${event.title}\n\nType: ${event.type}\nLocation: ${event.location}\nStart: ${new Date(event.startDate).toLocaleDateString()}\nEnd: ${new Date(event.endDate).toLocaleDateString()}\nParticipants: ${event.participantCount}\nPrize Pool: ${event.prizePool || 'N/A'}\n\nDescription: ${event.description}\n\nRegistration: ${event.registrationUrl}`)}
                    >
                      <Calendar className="w-4 h-4 mr-2" />
                      Register Now
                    </Button>
                  ) : (
                    <Button 
                      variant="outline" 
                      className="w-full border-gray-600 text-gray-400"
                      onClick={() => alert(`Event Details for: ${event.title}\n\nType: ${event.type}\nLocation: ${event.location}\nStart: ${new Date(event.startDate).toLocaleDateString()}\nEnd: ${new Date(event.endDate).toLocaleDateString()}\nParticipants: ${event.participantCount}\nPrize Pool: ${event.prizePool || 'N/A'}\n\nDescription: ${event.description}\n\nThis event has ended. Results may be available at: ${event.registrationUrl}`)}
                    >
                      <Trophy className="w-4 h-4 mr-2" />
                      View Results
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredEvents.length === 0 && (
          <div className="text-center py-12">
            <Calendar className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No events found</h3>
            <p className="text-gray-500">Try adjusting your search criteria</p>
          </div>
        )}
      </main>
      
      <Footer />
    </div>
  );
}