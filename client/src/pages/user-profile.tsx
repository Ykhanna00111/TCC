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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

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
  const { toast } = useToast();
  const queryClient = useQueryClient();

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
    select: (data: any) => data?.map((activity: any) => ({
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

  // Password change mutation
  const passwordMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest('POST', '/api/auth/change-password', data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Password changed successfully" });
      setEditForm({ ...editForm, currentPassword: "", newPassword: "", confirmPassword: "" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to change password", 
        variant: "destructive" 
      });
    },
  });

  // Profile update mutation
  const profileMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest('PATCH', '/api/auth/profile', data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Profile updated successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      setEditProfileOpen(false);
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to update profile", 
        variant: "destructive" 
      });
    },
  });

  // Handle form submission
  const handleSaveChanges = async () => {
    try {
      // Update profile if any profile fields are filled
      const profileData: any = {};
      if (editForm.firstName.trim()) profileData.firstName = editForm.firstName.trim();
      if (editForm.lastName.trim()) profileData.lastName = editForm.lastName.trim();
      if (editForm.email.trim()) profileData.email = editForm.email.trim();
      
      if (Object.keys(profileData).length > 0) {
        await profileMutation.mutateAsync(profileData);
      }

      // Change password if password fields are filled
      if (editForm.currentPassword || editForm.newPassword || editForm.confirmPassword) {
        if (!editForm.currentPassword || !editForm.newPassword || !editForm.confirmPassword) {
          toast({ 
            title: "Error", 
            description: "Please fill in all password fields", 
            variant: "destructive" 
          });
          return;
        }
        
        if (editForm.newPassword !== editForm.confirmPassword) {
          toast({ 
            title: "Error", 
            description: "New passwords don't match", 
            variant: "destructive" 
          });
          return;
        }
        
        await passwordMutation.mutateAsync({
          currentPassword: editForm.currentPassword,
          newPassword: editForm.newPassword,
          confirmPassword: editForm.confirmPassword
        });
      }

    } catch (error) {
      // Error handling is done in the mutations
    }
  };

  const getActivityIcon = (type: string) => {
    switch(type) {
      case 'job': return Briefcase;
      case 'course': return BookOpen;
      case 'event': return Calendar;
      case 'content': return FileText;
      default: return FileText;
    }
  };

  const achievements = [
    {
      title: "First Login",
      description: "Completed initial platform onboarding",
      icon: CheckCircle,
      color: "text-green-400"
    },
    {
      title: "Profile Setup",
      description: "Added personal information to profile",
      icon: UserIcon,
      color: "text-blue-400"
    },
    {
      title: "Active Member",
      description: "Regular platform engagement",
      icon: TrendingUp,
      color: "text-purple-400"
    }
  ];

  const dismissAnnouncement = (announcementId: number) => {
    dismissMutation.mutate(announcementId);
  };

  const markAsViewed = (announcementId: number) => {
    viewMutation.mutate(announcementId);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <Button 
            variant="outline" 
            size="sm"
            className="mb-4 border-gray-600 text-gray-300 hover:bg-gray-800"
            asChild
          >
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Profile Card */}
          <div className="lg:col-span-2">
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader className="pb-4">
                <CardTitle className="text-white text-lg">User Profile</CardTitle>
                <CardDescription className="text-gray-400">Manage your account settings and profile information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Profile Header */}
                <div className="flex items-center justify-between pb-6 border-b border-gray-700">
                  <div className="flex items-center space-x-4">
                    <div className="w-16 h-16 bg-green-600 rounded-full flex items-center justify-center">
                      <UserIcon className="w-8 h-8 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-white">
                        {(user as any)?.firstName && (user as any)?.lastName 
                          ? `${(user as any).firstName} ${(user as any).lastName}` 
                          : (user as any)?.username || 'User Profile'
                        }
                      </h3>
                      <p className="text-sm text-gray-300">Member since {(user as any)?.createdAt ? new Date((user as any).createdAt).toLocaleDateString() : 'Unknown'}</p>
                      <p className="text-sm text-gray-400">{(user as any)?.email}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant={(user as any)?.role === 'admin' ? 'default' : 'secondary'} className="mb-2">
                      {(user as any)?.role === 'creator' ? 'Content Creator' : (user as any)?.role === 'admin' ? 'Administrator' : 'Community Member'}
                    </Badge>
                  </div>
                </div>

                {/* Profile Statistics */}
                <div>
                  <h4 className="text-sm font-semibold mb-3 text-white">Profile Statistics</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-gray-700 rounded-lg p-3 text-center">
                      <div className="text-lg font-bold text-white">{userStats?.profileViews || 0}</div>
                      <div className="text-xs text-gray-400">Profile Views</div>
                    </div>
                    <div className="bg-gray-700 rounded-lg p-3 text-center">
                      <div className="text-lg font-bold text-white">{userStats?.jobsApplied || 0}</div>
                      <div className="text-xs text-gray-400">Jobs Applied</div>
                    </div>
                    <div className="bg-gray-700 rounded-lg p-3 text-center">
                      <div className="text-lg font-bold text-white">{userStats?.coursesEnrolled || 0}</div>
                      <div className="text-xs text-gray-400">Courses Enrolled</div>
                    </div>
                    <div className="bg-gray-700 rounded-lg p-3 text-center">
                      <div className="text-lg font-bold text-white">{userStats?.eventsAttended || 0}</div>
                      <div className="text-xs text-gray-400">Events Attended</div>
                    </div>
                  </div>
                </div>

                {/* Recent Activity */}
                <div>
                  <h4 className="text-sm font-semibold mb-3 text-white">Recent Activity</h4>
                  <div className="space-y-2">
                    {recentActivity.length > 0 ? (
                      recentActivity.slice(0, 5).map((activity: any, index: number) => {
                        const IconComponent = activity.icon;
                        return (
                          <div key={index} className="flex items-center gap-3 p-2 bg-gray-700 rounded-lg">
                            <IconComponent className="w-4 h-4 text-green-400" />
                            <div className="flex-1">
                              <div className="text-xs text-white">{activity.action} {activity.title}</div>
                              <div className="text-xs text-gray-400">{activity.date} • {activity.category}</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center text-sm text-gray-400 py-4">
                        <Clock className="h-8 w-8 text-gray-600 mx-auto mb-2" />
                        <p>No recent activity</p>
                        <p className="text-xs mt-1">Start exploring jobs, courses, and events to see activity here</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Edit Profile Button */}
                <div className="pt-4 border-t border-gray-700">
                  <Dialog open={editProfileOpen} onOpenChange={setEditProfileOpen}>
                    <DialogTrigger asChild>
                      <Button className="bg-green-600 hover:bg-green-700">
                        <Settings className="w-4 h-4 mr-2" />
                        Edit Profile
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md bg-gray-800 border-gray-600 text-white">
                      <DialogHeader>
                        <DialogTitle className="text-white">Edit Profile</DialogTitle>
                        <DialogDescription className="text-gray-400">
                          Update your profile information and change your password.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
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
                            value={(user as any)?.email || editForm.email}
                            disabled
                            placeholder={(user as any)?.email}
                            className="bg-gray-900 border-gray-600 opacity-60 cursor-not-allowed"
                          />
                          <p className="text-xs text-gray-500">Email cannot be changed</p>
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
                        <Button 
                          className="bg-green-600 hover:bg-green-700" 
                          onClick={handleSaveChanges}
                          disabled={profileMutation.isPending || passwordMutation.isPending}
                        >
                          {(profileMutation.isPending || passwordMutation.isPending) ? "Saving..." : "Save Changes"}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                  <Button variant="outline" className="ml-3" asChild>
                    <Link href="/professional-profile">Professional profile and privacy</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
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
                <div className="text-center text-sm text-gray-400">
                  <Bell className="h-8 w-8 text-gray-600 mx-auto mb-2" />
                  <p className="mb-3">Stay updated with platform news</p>
                  <Button variant="outline" size="sm" className="w-full border-green-400 text-green-400 text-xs" asChild>
                    <Link href="/news">
                      <Bell className="w-3 h-3 mr-1" />
                      View All News
                    </Link>
                  </Button>
                </div>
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