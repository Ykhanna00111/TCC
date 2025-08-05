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
  LogOut,
  Plus
} from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import logoPath from "@assets/Elegant_Cybersecurity_Logo_with_Metallic_Silver_Accents-removebg-preview_1754389111349.png";

export default function Dashboard() {
  const { user } = useAuth();
  
  const { data: jobs = [] } = useQuery({ queryKey: ["/api/jobs"] });
  const { data: courses = [] } = useQuery({ queryKey: ["/api/courses"] });
  const { data: content = [] } = useQuery({ queryKey: ["/api/content"] });
  const { data: events = [] } = useQuery({ queryKey: ["/api/events"] });
  const { data: news = [] } = useQuery({ queryKey: ["/api/news"] });

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      queryClient.clear();
      window.location.reload();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const isCreator = user?.role === 'creator';

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <style>{`
        .logo-container-small {
          perspective: 1000px;
        }
        
        .logo-flip-small {
          animation: logoFlipSmall 6s linear infinite;
          transform-style: preserve-3d;
          position: relative;
        }
        
        .logo-front-small, .logo-back-small {
          position: absolute;
          top: 0;
          left: 0;
          backface-visibility: hidden;
        }
        
        .logo-back-small {
          transform: rotateY(180deg);
        }
        
        @keyframes logoFlipSmall {
          0% {
            transform: rotateY(0deg);
          }
          100% {
            transform: rotateY(360deg);
          }
        }
      `}</style>
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="logo-container-small">
                <div className="logo-flip-small w-10 h-10">
                  <img 
                    src={logoPath} 
                    alt="CyberInfoSec Logo" 
                    className="logo-front-small w-10 h-10 object-contain"
                  />
                  <img 
                    src={logoPath} 
                    alt="CyberInfoSec Logo" 
                    className="logo-back-small w-10 h-10 object-contain"
                  />
                </div>
              </div>
              <span className="text-xl font-bold text-white">CyberInfoSec</span>
            </div>
            
            <div className="flex items-center space-x-4">
              <span className="text-gray-300">
                Welcome, {user?.firstName || user?.email}
              </span>
              <Badge variant={isCreator ? "default" : "secondary"}>
                {isCreator ? "Creator" : "User"}
              </Badge>
              <Button
                onClick={handleLogout}
                variant="ghost"
                size="sm"
                className="text-gray-300 hover:text-white"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">
            Welcome to CyberInfoSec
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
                <p className="text-2xl font-bold text-white">{content.length}</p>
                <p className="text-gray-400 text-sm">Articles</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="flex items-center p-6">
              <Calendar className="text-orange-400 w-8 h-8 mr-4" />
              <div>
                <p className="text-2xl font-bold text-white">{events.length}</p>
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
              {jobs.slice(0, 3).map((job: any) => (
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
                <CardTitle className="text-white">Popular Courses</CardTitle>
                <CardDescription className="text-gray-400">
                  Learn new cybersecurity skills
                </CardDescription>
              </div>
              <GraduationCap className="text-green-400 w-6 h-6" />
            </CardHeader>
            <CardContent className="space-y-4">
              {courses.slice(0, 3).map((course: any) => (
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
              {news.slice(0, 3).map((article: any) => (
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

        {/* Creator Actions */}
        {isCreator && (
          <div className="mt-8">
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <Plus className="w-5 h-5 mr-2" />
                  Creator Actions
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Manage your content and contributions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Button variant="outline" className="h-20 flex flex-col" asChild>
                    <Link href="/create-job">
                      <Briefcase className="w-6 h-6 mb-2" />
                      Post Job
                    </Link>
                  </Button>
                  <Button variant="outline" className="h-20 flex flex-col" asChild>
                    <Link href="/create-course">
                      <GraduationCap className="w-6 h-6 mb-2" />
                      Create Course
                    </Link>
                  </Button>
                  <Button variant="outline" className="h-20 flex flex-col" asChild>
                    <Link href="/create-content">
                      <FileText className="w-6 h-6 mb-2" />
                      Write Article
                    </Link>
                  </Button>
                  <Button variant="outline" className="h-20 flex flex-col" asChild>
                    <Link href="/create-event">
                      <Calendar className="w-6 h-6 mb-2" />
                      Host Event
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}