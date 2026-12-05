import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  User as UserIcon, 
  ArrowLeft,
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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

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
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['/api/auth/user'],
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
              <Badge className="mt-1 bg-purple-600 text-white">
                Creator Account
              </Badge>
            </div>
          </div>
          
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white">Publishing workspace</CardTitle>
                <CardDescription className="text-gray-400">
                  Manage your submissions and review their moderation status.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button variant="outline" asChild>
                  <Link href="/my-content">Manage your content</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/content-status">Review moderation status</Link>
                </Button>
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
                  <div className="text-white">{(user as any)?.createdAt
                    ? new Date((user as any).createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
                    : "Unavailable"}</div>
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
                        <Button className="bg-green-600 hover:bg-green-700">
                          Save Changes
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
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

          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}