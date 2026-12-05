import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Shield, 
  Briefcase, 
  GraduationCap, 
  FileText, 
  Calendar, 
  Newspaper,
  Users,
  TrendingUp,
  Plus
} from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import Header from "@/components/Header";
import type { Course, Job, News } from "@shared/schema";

export default function Dashboard() {
  const { user } = useAuth();
  
  const { data: jobs = [] } = useQuery<Job[]>({ queryKey: ["/api/jobs"] });
  const { data: courses = [] } = useQuery<Course[]>({ queryKey: ["/api/courses"] });
  const { data: content = [] } = useQuery({ queryKey: ["/api/content"] });
  const { data: events = [] } = useQuery({ queryKey: ["/api/events"] });
  const { data: news = [] } = useQuery<News[]>({ queryKey: ["/api/news"] });

  const isCreator = (user as any)?.role === 'creator';

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">
            Welcome to TheCyberConnect
          </h1>
          <p className="text-gray-400 text-lg">
            Your comprehensive cybersecurity platform for jobs, learning, and community.
          </p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <Briefcase className="text-blue-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{jobs.length}</p>
                <p className="text-gray-400 text-sm">Open Jobs</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <GraduationCap className="text-green-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{courses.length}</p>
                <p className="text-gray-400 text-sm">Courses</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <FileText className="text-purple-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{(content as any[]).length}</p>
                <p className="text-gray-400 text-sm">Articles</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <Calendar className="text-orange-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{(events as any[]).length}</p>
                <p className="text-gray-400 text-sm">Events</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <Newspaper className="text-red-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{news.length}</p>
                <p className="text-gray-400 text-sm">News</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Latest Jobs */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-white">Latest Jobs</CardTitle>
                <CardDescription className="text-gray-400">
                  Recent cybersecurity opportunities
                </CardDescription>
              </div>
              <Briefcase className="text-blue-400 w-6 h-6" />
            </CardHeader>
            <CardContent className="space-y-4">
              {jobs.slice(0, 3).map((job) => (
                <div key={job.id} className="p-3 bg-gray-700 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{job.title}</h4>
                  <p className="text-gray-400 text-xs">{job.company}</p>
                  <div className="flex items-center justify-between mt-2">
                    <Badge variant="outline" className="text-xs">
                      {job.type}
                    </Badge>
                    <span className="text-green-400 text-xs">{job.salary}</span>
                  </div>
                </div>
              ))}
              <Button variant="outline" className="w-full" asChild>
                <Link href="/dashboard/user">View All Jobs</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Latest Courses */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-white"><span className="whitespace-nowrap">Latest Courses</span></CardTitle>
                <CardDescription className="text-gray-400">
                  Recently added learning resources
                </CardDescription>
              </div>
              <GraduationCap className="text-green-400 w-6 h-6" />
            </CardHeader>
            <CardContent className="space-y-4">
              {courses.slice(0, 3).map((course) => (
                <div key={course.id} className="p-3 bg-gray-700 rounded-lg">
                  <h4 className="font-semibold text-white text-sm">{course.title}</h4>
                  <p className="text-gray-400 text-xs">{course.category}</p>
                  <div className="flex items-center justify-between mt-2">
                    <Badge variant="outline" className="text-xs">
                      {course.level}
                    </Badge>
                    <span className="text-green-400 text-xs">
                      {course.isFree ? 'FREE' : `$${course.price}`}
                    </span>
                  </div>
                </div>
              ))}
              <Button variant="outline" className="w-full" asChild>
                <Link href="/dashboard/user">View All Courses</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Latest News */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-white">Latest News</CardTitle>
                <CardDescription className="text-gray-400">
                  Cybersecurity updates and alerts
                </CardDescription>
              </div>
              <Newspaper className="text-red-400 w-6 h-6" />
            </CardHeader>
            <CardContent className="space-y-4">
              {news.slice(0, 3).map((article) => (
                <div key={article.id} className="p-3 bg-gray-700 rounded-lg">
                  <h4 className="font-semibold text-white text-sm line-clamp-2">{article.title}</h4>
                  <p className="text-gray-400 text-xs">{article.author}</p>
                  <div className="flex items-center justify-between mt-2">
                    <Badge variant={article.isBreaking ? "destructive" : "outline"} className="text-xs">
                      {article.category}
                    </Badge>
                    <span className="text-gray-400 text-xs">{article.views} views</span>
                  </div>
                </div>
              ))}
              <Button variant="outline" className="w-full" asChild>
                <Link href="/dashboard/user">View All News</Link>
              </Button>
            </CardContent>
          </Card>
        </div>


      </div>
    </div>
  );
}