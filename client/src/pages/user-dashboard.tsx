import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Briefcase, BookOpen, Calendar, FileText, Newspaper, TrendingUp, Users, Target, Shield } from "lucide-react";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";
import Header from "@/components/Header";
import Footer from "@/components/footer";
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

  const { data: stats = {}, isLoading: statsLoading } = useQuery({
    queryKey: ['/api/platform/stats'],
  });

  const isLoading = jobsLoading || coursesLoading || eventsLoading || contentLoading || newsLoading || statsLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading dashboard...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        {/* Welcome & Platform Overview */}
        <div className="mb-8">
          <Card className="bg-gradient-to-r from-gray-800 to-gray-900 border-green-400">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-3xl mb-2">
                    Welcome to <span className="text-white">The</span><span className="text-green-400">CyberConnect</span>
                  </CardTitle>
                  <CardDescription className="text-lg text-gray-300">
                    Your comprehensive cybersecurity community platform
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

              {/* Live Platform Statistics */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-green-400">{(stats as any).totalJobs || 0}</div>
                  <div className="text-sm text-gray-400">Active Jobs</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-blue-400">{(stats as any).totalCourses || 0}</div>
                  <div className="text-sm text-gray-400">Courses</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-purple-400">{(stats as any).activeEvents || 0}</div>
                  <div className="text-sm text-gray-400">Active Events</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-yellow-400">{(stats as any).totalContent || 0}</div>
                  <div className="text-sm text-gray-400">Articles</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-red-400">{(stats as any).totalViews || 0}</div>
                  <div className="text-sm text-gray-400">Total Views</div>
                </div>
              </div>

              <div className="text-center">
                <Badge className="bg-green-600 text-white px-4 py-2">
                  <Users className="w-4 h-4 mr-2" />
                  Join cybersecurity professionals
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>





        {/* Quick Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Latest Jobs Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <Briefcase className="w-5 h-5 mr-2 text-green-400" />
                Latest Jobs
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(jobs as any[]).slice(0, 3).map((job: any) => (
                <div key={job.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{job.title}</h4>
                  <p className="text-gray-400 text-xs">{job.company}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-green-400 border-green-400">
                    {job.salary}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400" asChild>
                <Link href="/jobs">View All Jobs</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Popular Courses Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <BookOpen className="w-5 h-5 mr-2 flex-shrink-0 text-blue-400" />
                <span className="whitespace-nowrap">Popular Courses</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(courses as any[]).slice(0, 3).map((course: any) => (
                <div key={course.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{course.title}</h4>
                  <p className="text-gray-400 text-xs">{course.category}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-blue-400 border-blue-400">
                    {course.isFree ? 'FREE' : `$${course.price}`}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full border-blue-400 text-blue-400" asChild>
                <Link href="/courses">View All Courses</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Events & CTFs Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <Calendar className="w-5 h-5 mr-2 text-purple-400" />
                Events & CTFs
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(events as any[]).slice(0, 3).map((event: any) => (
                <div key={event.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{event.title}</h4>
                  <p className="text-gray-400 text-xs">{event.location}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-purple-400 border-purple-400">
                    {event.type}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full border-purple-400 text-purple-400" asChild>
                <Link href="/events">View All Events</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Content Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <FileText className="w-5 h-5 mr-2 text-yellow-400" />
                Latest Content
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(content as any[]).slice(0, 3).map((article: any) => (
                <div key={article.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{article.title}</h4>
                  <p className="text-gray-400 text-xs">{article.category}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-yellow-400 border-yellow-400">
                    {article.type}
                  </Badge>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full border-yellow-400 text-yellow-400" asChild>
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