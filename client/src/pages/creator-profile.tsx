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
  TrendingUp,
  Award,
  Star,
  Users,
  ArrowLeft,
  BarChart3
} from "lucide-react";
import Header from "@/components/Header";
import { Link } from "wouter";

export default function CreatorProfile() {
  const { data: user } = useQuery({
    queryKey: ['/api/auth/user'],
  });

  const { data: jobs = [] } = useQuery({ queryKey: ['/api/jobs'] });
  const { data: courses = [] } = useQuery({ queryKey: ['/api/courses'] });
  const { data: events = [] } = useQuery({ queryKey: ['/api/events'] });
  const { data: content = [] } = useQuery({ queryKey: ['/api/content'] });

  // Fetch live creator statistics from the backend
  const { data: creatorStats } = useQuery({
    queryKey: ['/api/user/profile/stats'],
    initialData: {
      profileViews: 0,
      totalTimeSpent: 0,
      jobsApplied: 0,
      jobsSaved: 0,
      coursesEnrolled: 0,
      coursesCompleted: 0,
      eventsRegistered: 0,
      eventsAttended: 0,
      contentViewed: 0,
      contentLiked: 0,
      // Creator-specific stats
      totalViews: 0,
      totalLikes: 0,
      totalEnrollments: 0,
      totalApplications: 0,
      avgRating: 0,
      followers: 0
    }
  });

  // Get content analytics from actual created content with views and likes
  const contentAnalytics = [
    ...(content as any[]).slice(0, 3).map(item => ({
      id: item.id,
      title: item.title,
      type: "tutorial",
      views: item.views || 0,
      likes: item.likes || 0,
      category: item.category
    })),
    ...(courses as any[]).slice(0, 2).map(item => ({
      id: item.id,
      title: item.title,
      type: "course", 
      views: item.enrollmentCount * 5 || 0, // Estimate views from enrollments
      likes: Math.floor((item.enrollmentCount || 0) * 0.3), // Estimate likes
      category: item.category
    }))
  ].slice(0, 5);

  const achievements = [
    { title: "Top Creator", description: `${(creatorStats?.totalViews || 0).toLocaleString()}+ total views`, icon: Star, color: "text-yellow-400" },
    { title: "Educator", description: `${(courses as any[]).length} courses created`, icon: BookOpen, color: "text-blue-400" },
    { title: "Community Builder", description: `${(events as any[]).length} events organized`, icon: Users, color: "text-green-400" },
    { title: "Content Master", description: `${(content as any[]).length} pieces published`, icon: FileText, color: "text-purple-400" }
  ];

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'job': return 'text-green-400 border-green-400';
      case 'course': return 'text-blue-400 border-blue-400';
      case 'event': return 'text-purple-400 border-purple-400';
      case 'tutorial': return 'text-yellow-400 border-yellow-400';
      case 'writeup': return 'text-red-400 border-red-400';
      default: return 'text-gray-400 border-gray-400';
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/creator-dashboard">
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
                {user?.firstName} {user?.lastName}
              </h1>
              <p className="text-gray-400">{user?.email}</p>
              <Badge className="mt-1 bg-purple-600 text-white">
                Creator Account
              </Badge>
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-green-400">{(creatorStats?.totalViews || 0).toLocaleString()}</div>
              <div className="text-sm text-gray-400">Total Views</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-400">{creatorStats?.totalLikes || 0}</div>
              <div className="text-sm text-gray-400">Total Likes</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-400">{creatorStats?.totalEnrollments || 0}</div>
              <div className="text-sm text-gray-400">Enrollments</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-400">{Number(creatorStats?.avgRating || 0).toFixed(1)}</div>
              <div className="text-sm text-gray-400">Avg Rating</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-400">{creatorStats?.followers || 0}</div>
              <div className="text-sm text-gray-400">Followers</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Content Analytics */}
          <div className="lg:col-span-2 space-y-6">
            {/* Statistics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-green-400">{(jobs as any[]).length}</div>
                      <div className="text-xs text-gray-400">Jobs Posted</div>
                    </div>
                    <Briefcase className="w-6 h-6 text-green-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-blue-400">{(courses as any[]).length}</div>
                      <div className="text-xs text-gray-400">Courses Created</div>
                    </div>
                    <BookOpen className="w-6 h-6 text-blue-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-purple-400">{(events as any[]).length}</div>
                      <div className="text-xs text-gray-400">Events Organized</div>
                    </div>
                    <Calendar className="w-6 h-6 text-purple-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-yellow-400">{(content as any[]).length}</div>
                      <div className="text-xs text-gray-400">Content Published</div>
                    </div>
                    <FileText className="w-6 h-6 text-yellow-400" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Content Performance */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <BarChart3 className="w-5 h-5 mr-2 text-green-400" />
                  Content Performance
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Analytics for your published content
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {contentAnalytics.map((item) => (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-semibold text-white text-sm line-clamp-1">{item.title}</h4>
                        <Badge variant="outline" className={`text-xs ${getTypeColor(item.type)}`}>
                          {item.type}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-400">{item.category}</p>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center text-blue-400">
                        <Eye className="w-4 h-4 mr-1" />
                        <span>{item.views}</span>
                      </div>
                      <div className="flex items-center text-red-400">
                        <Heart className="w-4 h-4 mr-1" />
                        <span>{item.likes}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Performance Insights */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white">Performance Insights</CardTitle>
                <CardDescription className="text-gray-400">
                  How your content is performing
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="text-center p-4 bg-gray-900 rounded-lg">
                    <div className="text-xl font-bold text-green-400 mb-1">
                      {contentAnalytics.length > 0 ? Math.round((creatorStats?.totalViews || 0) / contentAnalytics.length) : 0}
                    </div>
                    <div className="text-xs text-gray-400">Avg Views per Content</div>
                  </div>
                  <div className="text-center p-4 bg-gray-900 rounded-lg">
                    <div className="text-xl font-bold text-red-400 mb-1">
                      {contentAnalytics.length > 0 ? Math.round((creatorStats?.totalLikes || 0) / contentAnalytics.length) : 0}
                    </div>
                    <div className="text-xs text-gray-400">Avg Likes per Content</div>
                  </div>
                  <div className="text-center p-4 bg-gray-900 rounded-lg">
                    <div className="text-xl font-bold text-blue-400 mb-1">
                      {(creatorStats?.totalViews || 0) > 0 ? Math.round(((creatorStats?.totalLikes || 0) / (creatorStats?.totalViews || 1)) * 100) : 0}%
                    </div>
                    <div className="text-xs text-gray-400">Engagement Rate</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Creator Info */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Creator Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm">
                  <div className="text-gray-400">Creator since</div>
                  <div className="text-white">{user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Recently joined'}</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Profile Views</div>
                  <div className="text-white">{(creatorStats?.profileViews || 0).toLocaleString()}</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Average Rating</div>
                  <div className="flex items-center">
                    <div className="text-white mr-2">{Number(creatorStats?.avgRating || 0).toFixed(1)}</div>
                    <div className="flex">
                      {[...Array(5)].map((_, i) => (
                        <Star 
                          key={i} 
                          className={`w-3 h-3 ${i < Math.floor(Number(creatorStats?.avgRating || 0)) ? 'text-yellow-400 fill-current' : 'text-gray-600'}`} 
                        />
                      ))}
                    </div>
                  </div>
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
                <CardTitle className="text-white text-sm">Creator Achievements</CardTitle>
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

            {/* Quick Actions */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400 text-xs" asChild>
                  <Link href="/create-content">Create Content</Link>
                </Button>
                <Button variant="outline" size="sm" className="w-full border-blue-400 text-blue-400 text-xs" asChild>
                  <Link href="/my-content">Manage Content</Link>
                </Button>
                <Button variant="outline" size="sm" className="w-full border-purple-400 text-purple-400 text-xs" asChild>
                  <Link href="/create-event">Create Event</Link>
                </Button>
              </CardContent>
            </Card>

            {/* Recent Metrics */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">This Month</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Total Views</span>
                  <span className="text-green-400">{(creatorStats?.totalViews || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Total Likes</span>
                  <span className="text-red-400">{creatorStats?.totalLikes || 0}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Followers</span>
                  <span className="text-purple-400">{creatorStats?.followers || 0}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Engagement Rate</span>
                  <span className="text-blue-400">
                    {(creatorStats?.totalViews || 0) > 0 ? ((creatorStats?.totalLikes || 0) / (creatorStats?.totalViews || 1) * 100).toFixed(1) : '0.0'}%
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}