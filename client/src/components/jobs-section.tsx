import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Building, MapPin, DollarSign, Clock, Search } from "lucide-react";
import type { Job } from "@shared/schema";

export default function JobsSection() {
  const [searchTerm, setSearchTerm] = useState("");
  const [location, setLocation] = useState("");
  const [showAll, setShowAll] = useState(false);

  const { data: jobs = [], isLoading } = useQuery<Job[]>({
    queryKey: ["/api/jobs", { search: searchTerm, location }],
    enabled: true,
  });

  const displayedJobs = showAll ? jobs : jobs.slice(0, 3);

  const handleSearch = () => {
    // Search is handled by the query key change
  };

  if (isLoading) {
    return (
      <section id="jobs" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">
              <span className="matrix-glow">Cybersecurity Jobs</span> Worldwide
            </h2>
            <p className="text-xl cyber-muted max-w-2xl mx-auto">
              Discover opportunities from entry-level to senior positions across the globe
            </p>
          </div>
          <div className="grid gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="cyber-secondary cyber-border rounded-xl p-6 animate-pulse">
                <div className="h-6 bg-gray-700 rounded mb-4"></div>
                <div className="h-4 bg-gray-700 rounded mb-2"></div>
                <div className="h-4 bg-gray-700 rounded w-2/3"></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="jobs" className="py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-4">
            <span className="matrix-glow">Cybersecurity Jobs</span> Worldwide
          </h2>
          <p className="text-xl cyber-muted max-w-2xl mx-auto">
            Discover opportunities from entry-level to senior positions across the globe
          </p>
        </div>

        {/* Job Search Bar */}
        <Card className="cyber-secondary cyber-border mb-12">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-3 h-4 w-4 cyber-muted" />
                <Input
                  placeholder="Search jobs..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 cyber-dark cyber-border cyber-text"
                />
              </div>
              <div className="flex-1">
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger className="cyber-dark cyber-border cyber-text">
                    <SelectValue placeholder="All Locations" />
                  </SelectTrigger>
                  <SelectContent className="cyber-dark cyber-border">
                    <SelectItem value="all">All Locations</SelectItem>
                    <SelectItem value="Remote">Remote</SelectItem>
                    <SelectItem value="United States">United States</SelectItem>
                    <SelectItem value="Europe">Europe</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button 
                onClick={handleSearch}
                className="cyber-green-bg text-black px-8 py-3 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200"
              >
                Search
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Job Listings */}
        <div className="grid gap-6">
          {displayedJobs.length === 0 ? (
            <Card className="cyber-secondary cyber-border">
              <CardContent className="p-12 text-center">
                <p className="text-xl cyber-muted">No jobs found. Please try different search criteria.</p>
              </CardContent>
            </Card>
          ) : (
            displayedJobs.map((job) => (
              <Card key={job.id} className="cyber-secondary cyber-border hover:border-green-400 transition-all duration-200 hover:shadow-lg hover:shadow-green-400/10">
                <CardContent className="p-6">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-4 mb-3">
                        <div className="w-12 h-12 cyber-green-bg rounded-lg flex items-center justify-center">
                          <Building className="text-black text-lg" />
                        </div>
                        <div>
                          <h3 className="text-xl font-semibold cyber-text">{job.title}</h3>
                          <p className="cyber-muted">{job.company}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Badge className="bg-green-400/20 text-green-400">
                          <MapPin className="w-3 h-3 mr-1" />
                          {job.location}
                        </Badge>
                        {job.salary && (
                          <Badge className="bg-green-400/20 text-green-400">
                            <DollarSign className="w-3 h-3 mr-1" />
                            {job.salary}
                          </Badge>
                        )}
                        <Badge className="bg-green-400/20 text-green-400">
                          <Clock className="w-3 h-3 mr-1" />
                          {job.type}
                        </Badge>
                      </div>
                      <p className="cyber-muted">{job.description}</p>
                    </div>
                    <Button className="cyber-green-bg text-black px-6 py-2 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200 whitespace-nowrap">
                      Apply Now
                    </Button>
                  </div>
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
            {showAll ? "Show Less" : `View All Jobs (${jobs.length}+)`}
          </Button>
        </div>
      </div>
    </section>
  );
}
