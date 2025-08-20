import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  BarChart3,
  Settings,
  Mail,
  Bell,
  X
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function CreatorProfile() {
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  const { data: user } = useQuery({
    queryKey: ['/api/auth/user'],
  });

  const { data: jobs = [] } = useQuery({ queryKey: ['/api/jobs'] });
  const { data: courses = [] } = useQuery({ queryKey: ['/api/courses'] });
  const { data: events = [] } = useQuery({ queryKey: ['/api/events'] });
  const { data: content = [] } = useQuery({ queryKey: ['/api/content'] });

  // Fetch user announcements
  const { data: announcements = [] } = useQuery({
    queryKey: ['/api/user/announcements'],
  });

  const queryClient = useQueryClient();

  // Dismiss announcement mutation
  const dismissMutation = useMutation({
    mutationFn: async (announcementId: number) => {
      const response = await fetch(`/api/user/announcements/${announcementId}/dismiss`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to dismiss announcement');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/user/announcements'] });
    },
  });

  // Mark announcement as viewed mutation
  const viewMutation = useMutation({
    mutationFn: async (announcementId: number) => {
      const response = await fetch(`/api/user/announcements/${announcementId}/view`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to mark as viewed');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/user/announcements'] });
    },
  });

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
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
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
                {(user as any)?.firstName} {(user as any)?.lastName}
              </h1>
              <p className="text-gray-400">{(user as any)?.email}</p>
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
                  <div className="text-white">{(user as any)?.createdAt ? new Date((user as any).createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Recently joined'}</div>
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
                  <Dialog open={editProfileOpen} onOpenChange={setEditProfileOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400">
                        <Settings className="w-4 h-4 mr-2" />
                        Edit Profile
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-gray-800 border-gray-700 text-white">
                      <DialogHeader>
                        <DialogTitle>Edit Creator Profile</DialogTitle>
                        <DialogDescription className="text-gray-400">
                          Update your creator profile information and password
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="firstName">First Name</Label>
                            <Input 
                              id="firstName"
                              value={editForm.firstName}
                              onChange={(e) => setEditForm({...editForm, firstName: e.target.value})}
                              placeholder={(user as any)?.firstName}
                              className="bg-gray-900 border-gray-600"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="lastName">Last Name</Label>
                            <Input 
                              id="lastName"
                              value={editForm.lastName}
                              onChange={(e) => setEditForm({...editForm, lastName: e.target.value})}
                              placeholder={(user as any)?.lastName}
                              className="bg-gray-900 border-gray-600"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="email" className="flex items-center">
                            <Mail className="w-4 h-4 mr-2" />
                            Email Address
                          </Label>
                          <Input 
                            id="email"
                            type="email"
                            value={editForm.email}
                            onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                            placeholder={(user as any)?.email}
                            className="bg-gray-900 border-gray-600"
                          />
                        </div>
                        <div className="border-t border-gray-700 pt-4">
                          <h4 className="text-sm font-semibold mb-3">Change Password</h4>
                          <div className="space-y-3">
                            <div className="space-y-2">
                              <Label htmlFor="currentPassword">Current Password</Label>
                              <Input 
                                id="currentPassword"
                                type="password"
                                value={editForm.currentPassword}
                                onChange={(e) => setEditForm({...editForm, currentPassword: e.target.value})}
                                placeholder="Enter current password"
                                className="bg-gray-900 border-gray-600"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="newPassword">New Password</Label>
                              <Input 
                                id="newPassword"
                                type="password"
                                value={editForm.newPassword}
                                onChange={(e) => setEditForm({...editForm, newPassword: e.target.value})}
                                placeholder="Enter new password"
                                className="bg-gray-900 border-gray-600"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="confirmPassword">Confirm New Password</Label>
                              <Input 
                                id="confirmPassword"
                                type="password"
                                value={editForm.confirmPassword}
                                onChange={(e) => setEditForm({...editForm, confirmPassword: e.target.value})}
                                placeholder="Confirm new password"
                                className="bg-gray-900 border-gray-600"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end gap-3">
                        <Button variant="outline" onClick={() => setEditProfileOpen(false)}>
                          Cancel
                        </Button>
                        <Button className="bg-green-600 hover:bg-green-700">
                          Save Changes
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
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

            {/* News & Announcements */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  News & Announcements
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {announcements.length > 0 ? (
                  announcements.slice(0, 3).map((announcement: any) => (
                    <div key={announcement.id} className="border border-gray-700 rounded-lg p-3 bg-gray-900">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge 
                              variant={announcement.type === 'banner' ? 'default' : 'secondary'}
                              className="text-xs"
                            >
                              {announcement.type}
                            </Badge>
                            {announcement.isDismissible && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-4 w-4 p-0 text-gray-400 hover:text-white"
                                onClick={() => dismissMutation.mutate(announcement.id)}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                          <h4 className="text-white text-sm font-medium mb-1">{announcement.title}</h4>
                          <p className="text-gray-400 text-xs line-clamp-2">{announcement.content}</p>
                          <div className="text-xs text-gray-500 mt-2">
                            {new Date(announcement.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center text-sm text-gray-400 py-4">
                    No announcements available
                  </div>
                )}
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
      
      <Footer />
    </div>
  );
}