import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Briefcase, MapPin, Building, DollarSign } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import BackButton from "@/components/back-button";
import { useState } from "react";

export default function JobsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [workTypeFilter, setWorkTypeFilter] = useState("all");

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['/api/jobs'],
  });

  const filteredJobs = (jobs as any[]).filter(job => {
    const matchesSearch = job.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         job.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         job.location.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || job.type === typeFilter;
    const matchesLevel = levelFilter === "all" || job.level === levelFilter;
    // Fix work type filtering to handle both workType and work_type field names
    const jobWorkType = job.workType || job.work_type;
    const matchesWorkType = workTypeFilter === "all" || jobWorkType === workTypeFilter;
    
    return matchesSearch && matchesType && matchesLevel && matchesWorkType && job.isActive;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading jobs...</div>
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
          <h1 className="text-3xl font-bold text-white mb-2">Cybersecurity Jobs</h1>
          <p className="text-gray-400">Find your next opportunity in cybersecurity</p>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
          <Input
            placeholder="Search jobs or companies..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-gray-800 border-gray-700 text-white"
          />
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Job Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="full-time">Full Time</SelectItem>
              <SelectItem value="part-time">Part Time</SelectItem>
              <SelectItem value="contract">Contract</SelectItem>
            </SelectContent>
          </Select>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Experience Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              <SelectItem value="entry">Entry Level</SelectItem>
              <SelectItem value="mid">Mid Level</SelectItem>
              <SelectItem value="senior">Senior Level</SelectItem>
            </SelectContent>
          </Select>
          <Select value={workTypeFilter} onValueChange={setWorkTypeFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Work Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Work Types</SelectItem>
              <SelectItem value="remote">Remote</SelectItem>
              <SelectItem value="onsite">Onsite</SelectItem>
              <SelectItem value="hybrid">Hybrid</SelectItem>
            </SelectContent>
          </Select>
          <Button 
            variant="outline" 
            onClick={() => {
              setSearchTerm("");
              setTypeFilter("all");
              setLevelFilter("all");
              setWorkTypeFilter("all");
            }}
            className="border-gray-700 text-gray-300 hover:bg-gray-800"
          >
            Clear Filters
          </Button>
        </div>

        {/* Jobs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredJobs.map((job: any) => (
            <Card key={job.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-white text-lg">{job.title}</CardTitle>
                    <CardDescription className="text-gray-400 flex items-center mt-1">
                      <Building className="w-4 h-4 mr-1" />
                      {job.company}
                    </CardDescription>
                  </div>
                  {job.companyLogo && (
                    <img 
                      src={job.companyLogo} 
                      alt={`${job.company} logo`}
                      className="w-12 h-12 rounded-lg object-cover"
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center text-gray-400">
                  <MapPin className="w-4 h-4 mr-2" />
                  <span>{job.location}</span>
                </div>
                
                <div className="flex items-center text-green-400">
                  <DollarSign className="w-4 h-4 mr-2" />
                  <span className="font-semibold">{job.salary}</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-blue-400 border-blue-400">
                    {job.type}
                  </Badge>
                  <Badge variant="outline" className="text-purple-400 border-purple-400">
                    {job.level}
                  </Badge>
                  <Badge variant="outline" className="text-cyan-400 border-cyan-400">
                    {job.workType}
                  </Badge>
                  {job.isActive && (
                    <Badge className="bg-green-500 text-black">
                      Active
                    </Badge>
                  )}
                </div>

                <p className="text-gray-300 text-sm line-clamp-3">
                  {job.description}
                </p>

                <Button 
                  className="w-full bg-green-600 hover:bg-green-700"
                  onClick={() => alert(`Job Details for: ${job.title}\n\nCompany: ${job.company}\nLocation: ${job.location}\nSalary: ${job.salary}\nType: ${job.type}\nLevel: ${job.level}\n\nDescription: ${job.description}\n\nRequirements: ${job.requirements}`)}
                >
                  <Briefcase className="w-4 h-4 mr-2" />
                  View Details
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredJobs.length === 0 && (
          <div className="text-center py-12">
            <Briefcase className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No jobs found</h3>
            <p className="text-gray-500">Try adjusting your search criteria</p>
          </div>
        )}
      </main>
      
      <Footer />
    </div>
  );
}