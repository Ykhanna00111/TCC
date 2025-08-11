import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  User as UserIcon, 
  Briefcase, 
  BookOpen, 
  Calendar, 
  FileText, 
  Eye, 
  Heart, 
  CheckCircle,
  Clock,
  Award,
  TrendingUp,
  ArrowLeft
} from "lucide-react";
import Header from "@/components/Header";
import { Link } from "wouter";

export default function UserProfile() {
  const { data: user } = useQuery({
    queryKey: ['/api/auth/user'],
  });

  // Mock user activity data (in real app, fetch from backend)
  const userStats = {
    jobsApplied: 12,
    jobsSaved: 8,
    coursesEnrolled: 5,
    coursesCompleted: 3,
    eventsRegistered: 7,
    eventsAttended: 4,
    contentViewed: 45,
    totalTimeSpent: "24h 30m",
    joinDate: "January 2024",
    profileViews: 156
  };

  const recentActivity = [
    { type: "course", title: "Network Security Fundamentals", action: "completed", date: "2 days ago", icon: BookOpen },
    { type: "job", title: "Senior Security Engineer", action: "applied", date: "3 days ago", icon: Briefcase },
    { type: "event", title: "CyberDefense CTF 2024", action: "registered", date: "1 week ago", icon: Calendar },
    { type: "content", title: "Advanced SQL Injection Techniques", action: "viewed", date: "1 week ago", icon: FileText },
    { type: "job", title: "Penetration Tester Role", action: "saved", date: "2 weeks ago", icon: Briefcase }
  ];

  const achievements = [
    { title: "Course Completion", description: "Completed 3 courses", icon: Award, color: "text-blue-400" },
    { title: "Active Learner", description: "Enrolled in 5+ courses", icon: BookOpen, color: "text-green-400" },
    { title: "Event Participant", description: "Attended 4 events", icon: Calendar, color: "text-purple-400" },
    { title: "Job Hunter", description: "Applied to 10+ jobs", icon: Briefcase, color: "text-yellow-400" }
  ];

  const getActionColor = (action: string) => {
    switch (action) {
      case 'completed': return 'text-green-400 border-green-400';
      case 'applied': return 'text-blue-400 border-blue-400';
      case 'registered': return 'text-purple-400 border-purple-400';
      case 'viewed': return 'text-yellow-400 border-yellow-400';
      case 'saved': return 'text-gray-400 border-gray-400';
      default: return 'text-gray-400 border-gray-400';
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
          
          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center">
              <UserIcon className="w-8 h-8 text-gray-400" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">
                {(user as any)?.firstName} {(user as any)?.lastName}
              </h1>
              <p className="text-gray-400">{(user as any)?.email}</p>
              <Badge className="mt-1 bg-green-600 text-white">
                User Account
              </Badge>
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-green-400">{userStats.profileViews}</div>
              <div className="text-sm text-gray-400">Profile Views</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-400">{userStats.totalTimeSpent}</div>
              <div className="text-sm text-gray-400">Time Spent</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-400">{userStats.coursesCompleted}</div>
              <div className="text-sm text-gray-400">Completed</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-400">{userStats.eventsAttended}</div>
              <div className="text-sm text-gray-400">Events Attended</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Activity Overview */}
          <div className="lg:col-span-2 space-y-6">
            {/* Statistics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-blue-400">{userStats.jobsApplied}</div>
                      <div className="text-xs text-gray-400">Jobs Applied</div>
                    </div>
                    <Briefcase className="w-6 h-6 text-blue-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-green-400">{userStats.coursesEnrolled}</div>
                      <div className="text-xs text-gray-400">Courses Enrolled</div>
                    </div>
                    <BookOpen className="w-6 h-6 text-green-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-purple-400">{userStats.eventsRegistered}</div>
                      <div className="text-xs text-gray-400">Events Registered</div>
                    </div>
                    <Calendar className="w-6 h-6 text-purple-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-yellow-400">{userStats.contentViewed}</div>
                      <div className="text-xs text-gray-400">Content Viewed</div>
                    </div>
                    <FileText className="w-6 h-6 text-yellow-400" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent Activity */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <TrendingUp className="w-5 h-5 mr-2 text-green-400" />
                  Recent Activity
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Your latest interactions on the platform
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {recentActivity.map((activity, index) => {
                  const IconComponent = activity.icon;
                  return (
                    <div key={index} className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                      <div className="flex items-center gap-3">
                        <IconComponent className="w-5 h-5 text-gray-400" />
                        <div>
                          <h4 className="font-semibold text-white text-sm">{activity.title}</h4>
                          <p className="text-xs text-gray-500">{activity.date}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className={`text-xs ${getActionColor(activity.action)}`}>
                        {activity.action}
                      </Badge>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Progress Overview */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white">Learning Progress</CardTitle>
                <CardDescription className="text-gray-400">
                  Track your educational journey
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5 text-green-400" />
                    <div>
                      <div className="font-semibold text-white text-sm">Course Completions</div>
                      <div className="text-xs text-gray-400">
                        {userStats.coursesCompleted} of {userStats.coursesEnrolled} enrolled courses
                      </div>
                    </div>
                  </div>
                  <div className="text-green-400 font-semibold">
                    {Math.round((userStats.coursesCompleted / userStats.coursesEnrolled) * 100)}%
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-blue-400" />
                    <div>
                      <div className="font-semibold text-white text-sm">Event Attendance</div>
                      <div className="text-xs text-gray-400">
                        {userStats.eventsAttended} of {userStats.eventsRegistered} registered events
                      </div>
                    </div>
                  </div>
                  <div className="text-blue-400 font-semibold">
                    {Math.round((userStats.eventsAttended / userStats.eventsRegistered) * 100)}%
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Profile Info */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Profile Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm">
                  <div className="text-gray-400">Member since</div>
                  <div className="text-white">{userStats.joinDate}</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Account Type</div>
                  <div className="text-white">User</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Location</div>
                  <div className="text-white">Not specified</div>
                </div>
                <div className="mt-4">
                  <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400">
                    Edit Profile
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Achievements */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Achievements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {achievements.map((achievement, index) => {
                  const IconComponent = achievement.icon;
                  return (
                    <div key={index} className="flex items-center gap-3 p-2">
                      <IconComponent className={`w-5 h-5 ${achievement.color}`} />
                      <div>
                        <div className="font-semibold text-white text-xs">{achievement.title}</div>
                        <div className="text-xs text-gray-400">{achievement.description}</div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Saved Items */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Saved Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-center text-sm text-gray-400">
                  <div className="text-lg font-bold text-white">{userStats.jobsSaved}</div>
                  <div>Jobs Saved</div>
                </div>
                <Button variant="outline" size="sm" className="w-full border-gray-600 text-gray-300 text-xs">
                  View Saved Jobs
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}