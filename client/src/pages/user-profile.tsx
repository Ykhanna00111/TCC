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
  CheckCircle,
  Clock,
  Award,
  TrendingUp,
  ArrowLeft,
  Mail,
  Settings,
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

export default function UserProfile() {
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

  // Fetch live user statistics from the backend
  const { data: userStats } = useQuery({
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
      contentLiked: 0
    }
  });

  // Fetch live user activities
  const { data: recentActivity = [] } = useQuery({
    queryKey: ['/api/user/activities'],
    select: (data) => data?.map((activity: any) => ({
      type: activity.type,
      title: activity.targetTitle,
      action: activity.action,
      date: new Date(activity.createdAt).toLocaleDateString(),
      icon: getActivityIcon(activity.type),
      category: activity.targetCategory
    })) || []
  });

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

  const achievements = [
    { title: "Course Completion", description: `Completed ${userStats?.coursesCompleted || 0} courses`, icon: Award, color: "text-blue-400" },
    { title: "Active Learner", description: `Enrolled in ${userStats?.coursesEnrolled || 0} courses`, icon: BookOpen, color: "text-green-400" },
    { title: "Event Participant", description: `Attended ${userStats?.eventsAttended || 0} events`, icon: Calendar, color: "text-purple-400" },
    { title: "Job Hunter", description: `Applied to ${userStats?.jobsApplied || 0} jobs`, icon: Briefcase, color: "text-yellow-400" }
  ];

  function getActivityIcon(type: string) {
    switch (type) {
      case 'course': return BookOpen;
      case 'job': return Briefcase;
      case 'event': return Calendar;
      case 'content': return FileText;
      default: return FileText;
    }
  }

  function formatTimeSpent(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
  }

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
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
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
              <div className="text-2xl font-bold text-green-400">{userStats?.profileViews || 0}</div>
              <div className="text-sm text-gray-400">Profile Views</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-400">{formatTimeSpent(userStats?.totalTimeSpent || 0)}</div>
              <div className="text-sm text-gray-400">Time Spent</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-400">{userStats?.coursesCompleted || 0}</div>
              <div className="text-sm text-gray-400">Completed</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-400">{userStats?.eventsAttended || 0}</div>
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
                      <div className="text-2xl font-bold text-blue-400">{userStats?.jobsApplied || 0}</div>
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
                      <div className="text-2xl font-bold text-green-400">{userStats?.coursesEnrolled || 0}</div>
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
                      <div className="text-2xl font-bold text-purple-400">{userStats?.eventsRegistered || 0}</div>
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
                      <div className="text-2xl font-bold text-yellow-400">{userStats?.contentViewed || 0}</div>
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
                        {userStats?.coursesCompleted || 0} of {userStats?.coursesEnrolled || 0} enrolled courses
                      </div>
                    </div>
                  </div>
                  <div className="text-green-400 font-semibold">
                    {(userStats?.coursesEnrolled || 0) > 0 ? Math.round(((userStats?.coursesCompleted || 0) / (userStats?.coursesEnrolled || 1)) * 100) : 0}%
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-blue-400" />
                    <div>
                      <div className="font-semibold text-white text-sm">Event Attendance</div>
                      <div className="text-xs text-gray-400">
                        {userStats?.eventsAttended || 0} of {userStats?.eventsRegistered || 0} registered events
                      </div>
                    </div>
                  </div>
                  <div className="text-blue-400 font-semibold">
                    {(userStats?.eventsRegistered || 0) > 0 ? Math.round(((userStats?.eventsAttended || 0) / (userStats?.eventsRegistered || 1)) * 100) : 0}%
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
                  <div className="text-white">{user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Recently joined'}</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Account Type</div>
                  <div className="text-white">{user?.role || 'User'}</div>
                </div>
                <div className="text-sm">
                  <div className="text-gray-400">Email</div>
                  <div className="text-white">{user?.email || 'Not specified'}</div>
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
                        <DialogTitle>Edit Profile</DialogTitle>
                        <DialogDescription className="text-gray-400">
                          Update your profile information and password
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
                              placeholder={user?.firstName}
                              className="bg-gray-900 border-gray-600"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="lastName">Last Name</Label>
                            <Input 
                              id="lastName"
                              value={editForm.lastName}
                              onChange={(e) => setEditForm({...editForm, lastName: e.target.value})}
                              placeholder={user?.lastName}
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
                            placeholder={user?.email}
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

            {/* Saved Items */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Saved Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-center text-sm text-gray-400">
                  <div className="text-lg font-bold text-white">{userStats?.jobsSaved || 0}</div>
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
      
      <Footer />
    </div>
  );
}