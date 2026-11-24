import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookOpen, Briefcase, Calendar, FileText, Plus, MapPin, Building, Users, Clock, Eye, ThumbsUp, TrendingUp } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import GlobalAnnouncements from "@/components/GlobalAnnouncements";
import BackButton from "@/components/back-button";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";
import { useState } from "react";

export default function CreatorDashboard() {
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();
  
  // Filter states for creator actions
  const [jobWorkType, setJobWorkType] = useState("");
  const [courseCategory, setCourseCategory] = useState("");
  const [contentType, setContentType] = useState("");
  const [eventType, setEventType] = useState("");

  const { data: jobs = [] } = useQuery({
    queryKey: ['/api/jobs'],
    enabled: !isLoading,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['/api/courses'],
    enabled: !isLoading,
  });

  const { data: events = [] } = useQuery({
    queryKey: ['/api/events'], 
    enabled: !isLoading,
  });

  const { data: content = [] } = useQuery({
    queryKey: ['/api/content'],
    enabled: !isLoading,
  });

  const { data: stats = {} } = useQuery({
    queryKey: ['/api/platform/stats'],
    enabled: !isLoading,
  });



  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="text-center">
          <div className="mb-4 text-4xl text-primary" aria-hidden="true">⟨⟩</div>
          <div>Loading creator dashboard...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-wide flex-1 px-gutter py-section">
        <GlobalAnnouncements />
        
        {/* Welcome Section */}
        <div className="mb-8">
          <Card className="border-primary/40 bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-page-title mb-2">
                    CyberConnect Creator Workspace
                  </CardTitle>
                  <CardDescription className="text-lg text-gray-300">
                    Your platform to create, share, and impact the cybersecurity community
                  </CardDescription>
                </div>
                <img src={logoPath} alt="TheCyberConnect Logo" className="w-16 h-16 object-contain" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 mb-6">
                Post jobs, create courses, organize events, publish content, and share updates with the community.
              </p>

              {/* Creator's Live Impact Statistics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-green-400">
                    {(user as any)?.id ? (jobs as any[]).filter((job: any) => job.posterId === (user as any).id).length : 0}
                  </div>
                  <div className="text-sm text-gray-400">Your Jobs Posted</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-blue-400">
                    {(user as any)?.id ? (courses as any[]).filter((course: any) => course.instructorId === (user as any).id).length : 0}
                  </div>
                  <div className="text-sm text-gray-400">Your Courses</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-purple-400">
                    {(user as any)?.id ? (events as any[]).filter((event: any) => event.organizerId === (user as any).id).length : 0}
                  </div>
                  <div className="text-sm text-gray-400">Your Events</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-orange-400">
                    {(user as any)?.id ? (content as any[]).filter((item: any) => item.authorId === (user as any).id).length : 0}
                  </div>
                  <div className="text-sm text-gray-400">Your Content</div>
                </div>
              </div>

              {/* Views & Likes Analytics */}
              <div className="mt-6 border-t border-border pt-6">
                <h3 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-green-400" />
                  Your Content Analytics
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="rounded-md border border-border bg-background p-4 text-center" data-testid="stat-content-views">
                    <Eye className="h-5 w-5 text-cyan-400 mx-auto mb-1" />
                    <div className="text-2xl font-bold text-cyan-400">
                      {(user as any)?.id
                        ? (content as any[])
                            .filter((item: any) => item.authorId === (user as any).id)
                            .reduce((sum: number, item: any) => sum + (item.views || 0), 0)
                        : 0}
                    </div>
                    <div className="text-sm text-gray-400">Content Views</div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-4 text-center" data-testid="stat-content-likes">
                    <ThumbsUp className="h-5 w-5 text-pink-400 mx-auto mb-1" />
                    <div className="text-2xl font-bold text-pink-400">
                      {(user as any)?.id
                        ? (content as any[])
                            .filter((item: any) => item.authorId === (user as any).id)
                            .reduce((sum: number, item: any) => sum + (item.likes || 0), 0)
                        : 0}
                    </div>
                    <div className="text-sm text-gray-400">Content Likes</div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-4 text-center" data-testid="stat-course-enrollments">
                    <Users className="h-5 w-5 text-yellow-400 mx-auto mb-1" />
                    <div className="text-2xl font-bold text-yellow-400">
                      {(user as any)?.id
                        ? (courses as any[])
                            .filter((course: any) => course.instructorId === (user as any).id)
                            .reduce((sum: number, course: any) => sum + (course.enrollmentCount || 0), 0)
                        : 0}
                    </div>
                    <div className="text-sm text-gray-400">Total Enrollments</div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-4 text-center" data-testid="stat-event-participants">
                    <Calendar className="h-5 w-5 text-green-400 mx-auto mb-1" />
                    <div className="text-2xl font-bold text-green-400">
                      {(user as any)?.id
                        ? (events as any[])
                            .filter((event: any) => event.organizerId === (user as any).id)
                            .reduce((sum: number, event: any) => sum + (event.participantCount || 0), 0)
                        : 0}
                    </div>
                    <div className="text-sm text-gray-400">Event Participants</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Creator Profile & Actions */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-6">Creator Profile & Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Post a Job */}
            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <Briefcase className="w-5 h-5 mr-2 text-green-400" />
                  Post a Job
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Share cybersecurity job opportunities
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select value={jobWorkType} onValueChange={setJobWorkType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select work type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="onsite">Onsite</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="w-full"
                  onClick={() => {
                    const params = jobWorkType ? `?workType=${jobWorkType}` : '';
                    window.location.href = `/create-job${params}`;
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Job Posting
                </Button>
              </CardContent>
            </Card>

            {/* New Course */}
            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <BookOpen className="w-5 h-5 mr-2 text-blue-400" />
                  New Course
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Create educational cybersecurity courses
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select value={courseCategory} onValueChange={setCourseCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Network Security">Network Security</SelectItem>
                    <SelectItem value="Penetration Testing">Penetration Testing</SelectItem>
                    <SelectItem value="Incident Response">Incident Response</SelectItem>
                    <SelectItem value="Malware Analysis">Malware Analysis</SelectItem>
                    <SelectItem value="Web Security">Web Security</SelectItem>
                    <SelectItem value="Cryptography">Cryptography</SelectItem>
                    <SelectItem value="Digital Forensics">Digital Forensics</SelectItem>
                    <SelectItem value="Cloud Security">Cloud Security</SelectItem>
                    <SelectItem value="Mobile Security">Mobile Security</SelectItem>
                    <SelectItem value="IoT Security">IoT Security</SelectItem>
                    <SelectItem value="DevSecOps">DevSecOps</SelectItem>
                    <SelectItem value="Risk Management">Risk Management</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="w-full"
                  onClick={() => {
                    const params = courseCategory ? `?category=${courseCategory}` : '';
                    window.location.href = `/create-course${params}`;
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Course
                </Button>
              </CardContent>
            </Card>

            {/* Content Generation */}
            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <FileText className="w-5 h-5 mr-2 text-purple-400" />
                  Content Generation
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Share articles, writeups, and educational content
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select value={contentType} onValueChange={setContentType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select content type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="research-paper">Research Papers</SelectItem>
                    <SelectItem value="article">Articles</SelectItem>
                    <SelectItem value="writeup">Writeups</SelectItem>
                    <SelectItem value="walkthrough">Walkthroughs</SelectItem>
                    <SelectItem value="video">Videos</SelectItem>
                    <SelectItem value="lab">Labs</SelectItem>
                    <SelectItem value="promotion">Promotions</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="w-full"
                  onClick={() => {
                    const params = contentType ? `?type=${contentType}` : '';
                    window.location.href = `/create-content${params}`;
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Content
                </Button>
              </CardContent>
            </Card>

            {/* Host an Event */}
            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <Calendar className="w-5 h-5 mr-2 text-orange-400" />
                  Host an Event
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Organize CTFs, conferences, and workshops
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select value={eventType} onValueChange={setEventType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select event type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hackathon">Hackathon</SelectItem>
                    <SelectItem value="ctf">CTF</SelectItem>
                    <SelectItem value="bug-bounty">Bug Bounty</SelectItem>
                    <SelectItem value="conference">Conference</SelectItem>
                    <SelectItem value="webinar">Webinar</SelectItem>
                    <SelectItem value="workshop">Workshop</SelectItem>
                    <SelectItem value="networking">Networking</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="w-full"
                  onClick={() => {
                    const params = eventType ? `?type=${eventType}` : '';
                    window.location.href = `/create-event${params}`;
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Event
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white">Quick Actions</CardTitle>
              <CardDescription className="text-gray-400">
                Common creator tasks and shortcuts
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => window.location.href = '/my-content'}
              >
                <FileText className="w-4 h-4 mr-2" />
                View My Content
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => window.location.href = '/content-status'}
              >
                <Clock className="w-4 h-4 mr-2" />
                Content Status
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => window.location.href = '/creator-profile'}
              >
                <Users className="w-4 h-4 mr-2" />
                Manage Profile
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white">Platform Impact</CardTitle>
              <CardDescription className="text-gray-400">
                Your contribution to the cybersecurity community
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center">
                <div className="text-3xl font-bold text-green-400 mb-2">
                  {(jobs as any[]).length + (courses as any[]).length + (events as any[]).length + (content as any[]).length}
                </div>
                <div className="text-gray-400">Total Items Created</div>
              </div>

            </CardContent>
          </Card>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}