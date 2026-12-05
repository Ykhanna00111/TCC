import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Briefcase, BookOpen, Calendar, FileText, Newspaper, TrendingUp, Users, Target, Shield } from "lucide-react";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import GlobalAnnouncements from "@/components/GlobalAnnouncements";
import BackButton from "@/components/back-button";
import { Link } from "wouter";

export default function UserDashboard() {
  const { data: jobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ['/api/jobs'],
  });

  const { data: courses = [], isLoading: coursesLoading } = useQuery({
    queryKey: ['/api/courses'],
  });

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['/api/events'],
  });

  const { data: content = [], isLoading: contentLoading } = useQuery({
    queryKey: ['/api/content'],
  });

  const { data: news = [], isLoading: newsLoading } = useQuery({
    queryKey: ['/api/news'],
  });

  const { data: stats = {}, isLoading: statsLoading, isError: statsError } = useQuery({
    queryKey: ['/api/platform/stats'],
  });

  const isLoading = jobsLoading || coursesLoading || eventsLoading || contentLoading || newsLoading || statsLoading;
  const displayPlatformStat = (value: unknown) =>
    statsError || typeof value !== "number" || !Number.isFinite(value)
      ? "Unavailable"
      : value.toLocaleString();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Header />
        <div className="mx-auto max-w-wide px-gutter py-section">
          <div className="text-center">
            <div className="mb-4 text-4xl text-primary" aria-hidden="true">⟨⟩</div>
            <div>Loading dashboard...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      <main className="mx-auto w-full max-w-wide flex-1 px-gutter py-section">
        <GlobalAnnouncements />
        {/* Welcome & Platform Overview */}
        <div className="mb-8">
          <Card className="border-primary/40 bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-page-title mb-2">
                    Welcome to CyberConnect
                  </CardTitle>
                  <CardDescription className="text-lg text-gray-300">
                    Your place to explore cybersecurity opportunities and learning.
                  </CardDescription>
                </div>
                <img src={logoPath} alt="TheCyberConnect Logo" className="w-16 h-16 object-contain" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 mb-6">
                Discover job opportunities, enhance your skills, participate in events, read expert insights, 
                and stay informed with the latest cybersecurity developments.
              </p>

              {/* Platform resource counts */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-green-400">{displayPlatformStat((stats as any).totalJobs)}</div>
                  <div className="text-sm text-gray-400">Active Jobs</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-blue-400">{displayPlatformStat((stats as any).totalCourses)}</div>
                  <div className="text-sm text-gray-400">Courses</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-purple-400">{displayPlatformStat((stats as any).activeEvents)}</div>
                  <div className="text-sm text-gray-400">Active Events</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4 text-center">
                  <div className="text-2xl font-bold text-yellow-400">{displayPlatformStat((stats as any).totalContent)}</div>
                  <div className="text-sm text-gray-400">Content</div>
                </div>
              </div>

              <div className="text-center">
                <Badge className="bg-green-600 text-white px-4 py-2">
                  <Users className="w-4 h-4 mr-2" />
                  Cybersecurity resources
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>





        {/* Quick Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Latest Jobs Preview */}
          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <Briefcase className="w-5 h-5 mr-2 text-green-400" />
                Latest Jobs
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(jobs as any[]).slice(0, 3).map((job: any) => (
                <div key={job.id} className="rounded-md bg-background p-3">
                  <h4 className="font-semibold text-white text-sm">{job.title}</h4>
                  <p className="text-gray-400 text-xs">{job.company}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-green-400 border-green-400">
                    {job.salary}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/jobs">View All Jobs</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Latest Courses Preview */}
          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <BookOpen className="w-5 h-5 mr-2 flex-shrink-0 text-blue-400" />
                <span className="whitespace-nowrap">Latest Courses</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(courses as any[]).slice(0, 3).map((course: any) => (
                <div key={course.id} className="rounded-md bg-background p-3">
                  <h4 className="font-semibold text-white text-sm">{course.title}</h4>
                  <p className="text-gray-400 text-xs">{course.category}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-blue-400 border-blue-400">
                    {course.isFree ? 'FREE' : `$${course.price}`}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/courses">View All Courses</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Events & CTFs Preview */}
          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <Calendar className="w-5 h-5 mr-2 text-purple-400" />
                Events & CTFs
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(events as any[]).slice(0, 3).map((event: any) => (
                <div key={event.id} className="rounded-md bg-background p-3">
                  <h4 className="font-semibold text-white text-sm">{event.title}</h4>
                  <p className="text-gray-400 text-xs">{event.location}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-purple-400 border-purple-400">
                    {event.type}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/events">View All Events</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Content Preview */}
          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <FileText className="w-5 h-5 mr-2 text-yellow-400" />
                Latest Content
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(content as any[]).slice(0, 3).map((article: any) => (
                <div key={article.id} className="rounded-md bg-background p-3">
                  <h4 className="font-semibold text-white text-sm">{article.title}</h4>
                  <p className="text-gray-400 text-xs">{article.category}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-yellow-400 border-yellow-400">
                    {article.type}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/content">View All Content</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}