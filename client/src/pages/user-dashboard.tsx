import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Briefcase, BookOpen, Calendar, FileText, Newspaper, TrendingUp, Users, Target, Shield } from "lucide-react";
import Header from "@/components/Header";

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

  const isLoading = jobsLoading || coursesLoading || eventsLoading || contentLoading || newsLoading;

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
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome & Platform Overview */}
        <div className="mb-8">
          <Card className="bg-gradient-to-r from-gray-800 to-gray-900 border-green-400">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-3xl text-white mb-2">Welcome to CyberInfoSec</CardTitle>
                  <CardDescription className="text-lg text-gray-300">
                    Your comprehensive cybersecurity community platform
                  </CardDescription>
                </div>
                <Shield className="w-16 h-16 text-green-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 mb-6">
                Discover job opportunities, enhance your skills, participate in events, read expert insights, 
                and stay informed with the latest cybersecurity developments.
              </p>

              {/* Platform Statistics */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-green-400">{(jobs as any[]).length}</div>
                  <div className="text-sm text-gray-400">Active Jobs</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-blue-400">{(courses as any[]).length}</div>
                  <div className="text-sm text-gray-400">Courses</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-purple-400">{(events as any[]).length}</div>
                  <div className="text-sm text-gray-400">Events</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-yellow-400">{(content as any[]).length}</div>
                  <div className="text-sm text-gray-400">Articles</div>
                </div>
                <div className="text-center p-4 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-red-400">{(news as any[]).length}</div>
                  <div className="text-sm text-gray-400">News</div>
                </div>
              </div>

              <div className="text-center">
                <Badge className="bg-green-600 text-white px-4 py-2">
                  <Users className="w-4 h-4 mr-2" />
                  Join 10,000+ cybersecurity professionals
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Platform Navigation */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          <Card className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-green-400 transition-colors">
                    Job Opportunities
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Find your next cybersecurity role
                  </CardDescription>
                </div>
                <Briefcase className="w-8 h-8 text-green-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 text-sm mb-4">
                Browse {(jobs as any[]).length} active job postings from top companies worldwide.
              </p>
              <Button 
                className="w-full bg-green-600 hover:bg-green-700"
                onClick={() => window.location.href = '/jobs'}
              >
                Browse Jobs
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700 hover:border-blue-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-blue-400 transition-colors">
                    Learn & Grow
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Master cybersecurity skills
                  </CardDescription>
                </div>
                <BookOpen className="w-8 h-8 text-blue-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 text-sm mb-4">
                Access {(courses as any[]).length} expert-led courses from beginner to advanced levels.
              </p>
              <Button 
                className="w-full bg-blue-600 hover:bg-blue-700"
                onClick={() => window.location.href = '/courses'}
              >
                View Courses
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700 hover:border-purple-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-purple-400 transition-colors">
                    Events & CTFs
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Compete and network
                  </CardDescription>
                </div>
                <Calendar className="w-8 h-8 text-purple-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 text-sm mb-4">
                Join {(events as any[]).length} upcoming events including CTFs and conferences.
              </p>
              <Button 
                className="w-full bg-purple-600 hover:bg-purple-700"
                onClick={() => window.location.href = '/events'}
              >
                Check Events
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700 hover:border-yellow-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-yellow-400 transition-colors">
                    Expert Articles
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Read industry insights
                  </CardDescription>
                </div>
                <FileText className="w-8 h-8 text-yellow-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 text-sm mb-4">
                Explore {(content as any[]).length} articles, tutorials, and research papers.
              </p>
              <Button 
                className="w-full bg-yellow-600 hover:bg-yellow-700"
                onClick={() => window.location.href = '/articles'}
              >
                Read Articles
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700 hover:border-red-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-red-400 transition-colors">
                    Security News
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Stay informed on threats
                  </CardDescription>
                </div>
                <Newspaper className="w-8 h-8 text-red-400" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-300 text-sm mb-4">
                Get the latest updates on {(news as any[]).length} security alerts and breaches.
              </p>
              <Button 
                className="w-full bg-red-600 hover:bg-red-700"
                onClick={() => window.location.href = '/news'}
              >
                Latest News
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700 hover:border-cyan-400 transition-colors cursor-pointer group">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-white group-hover:text-cyan-400 transition-colors">
                    Platform Stats
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Community insights
                  </CardDescription>
                </div>
                <TrendingUp className="w-8 h-8 text-cyan-400" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-400">Total Resources:</span>
                  <span className="text-cyan-400 font-semibold">
                    {jobs.length + courses.length + events.length + content.length + news.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Active Members:</span>
                  <span className="text-cyan-400 font-semibold">10,247</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">This Month:</span>
                  <span className="text-cyan-400 font-semibold">+1,204</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
              <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400" onClick={() => window.location.href = '/jobs'}>
                View All Jobs
              </Button>
            </CardContent>
          </Card>

          {/* Popular Courses Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <BookOpen className="w-5 h-5 mr-2 text-blue-400" />
                Popular Courses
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
              <Button variant="outline" size="sm" className="w-full border-blue-400 text-blue-400" onClick={() => window.location.href = '/courses'}>
                View All Courses
              </Button>
            </CardContent>
          </Card>

          {/* Latest News & Articles Preview */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <Newspaper className="w-5 h-5 mr-2 text-red-400" />
                Latest Updates
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(news as any[]).slice(0, 2).map((article: any) => (
                <div key={article.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm line-clamp-2">{article.title}</h4>
                  <p className="text-gray-400 text-xs">{article.source}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-red-400 border-red-400">
                    {article.severity || 'Medium'}
                  </Badge>
                </div>
              ))}
              {(content as any[]).slice(0, 1).map((article: any) => (
                <div key={article.id} className="p-3 bg-gray-900 rounded-lg">
                  <h4 className="font-semibold text-white text-sm line-clamp-2">{article.title}</h4>
                  <p className="text-gray-400 text-xs">{article.author}</p>
                  <Badge variant="outline" className="text-xs mt-1 text-yellow-400 border-yellow-400">
                    Article
                  </Badge>
                </div>
              ))}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 border-red-400 text-red-400" onClick={() => window.location.href = '/news'}>
                  News
                </Button>
                <Button variant="outline" size="sm" className="flex-1 border-yellow-400 text-yellow-400" onClick={() => window.location.href = '/articles'}>
                  Articles
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}