import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertAnnouncementSchema } from "@shared/schema";
import { z } from "zod";
import { PlusCircle, Edit, Archive, BarChart3, Trash2, AlertCircle, Bell, Users, Target } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import BackButton from "@/components/back-button";

type Announcement = {
  id: number;
  title: string;
  message: string;
  type: 'banner' | 'popup' | 'feed' | 'highlight';
  status: 'draft' | 'active' | 'archived';
  targetAudience: 'all_users' | 'all_creators' | 'both' | 'specific_users' | 'specific_roles';
  targetUserIds: string[] | null;
  targetRoles: string[] | null;
  displayOrder: number;
  isDismissible: boolean;
  ctaText: string | null;
  ctaUrl: string | null;
  style: string;
  startDate: string | null;
  endDate: string | null;
  viewCount: number;
  clickCount: number;
  dismissCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

const announcementFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  message: z.string().min(1, "Message is required"),
  type: z.enum(["banner", "popup", "feed", "highlight"]),
  style: z.enum(["top_banner", "carousel_banner", "centered_popup", "bottom_corner_toast", "news_feed_section", "side_panel_news", "ticker", "spotlight"]),
  status: z.enum(["draft", "active", "archived"]),
  targetAudience: z.enum(["all_users", "all_creators", "both", "specific_users", "specific_roles"]),
  displayOrder: z.number().default(0),
  isDismissible: z.boolean().default(true),
  ctaText: z.string().optional(),
  ctaUrl: z.string().optional(),
  targetUserIds: z.string().optional(),
  targetRoles: z.string().optional(),
});

export default function AdminAnnouncements() {
  const [selectedTab, setSelectedTab] = useState("all");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch announcements
  const { data: announcements = [], isLoading, error } = useQuery<Announcement[]>({
    queryKey: ['/api/admin/announcements'],
    staleTime: 30000,
  });

  // Create announcement mutation
  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof announcementFormSchema>) => {
      const processedData = {
        ...data,
        targetUserIds: data.targetUserIds ? data.targetUserIds.split(',').map(id => id.trim()) : [],
        targetRoles: data.targetRoles ? data.targetRoles.split(',').map(role => role.trim()) : [],
      };
      const res = await apiRequest('POST', '/api/admin/announcements', processedData);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/announcements'] });
      setIsCreateDialogOpen(false);
      form.reset();
      toast({ description: "Announcement created successfully" });
    },
    onError: () => {
      toast({ description: "Failed to create announcement", variant: "destructive" });
    },
  });

  // Update announcement mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: z.infer<typeof announcementFormSchema> }) => {
      const processedData = {
        ...data,
        targetUserIds: data.targetUserIds ? data.targetUserIds.split(',').map(id => id.trim()) : [],
        targetRoles: data.targetRoles ? data.targetRoles.split(',').map(role => role.trim()) : [],
      };
      const res = await apiRequest('PATCH', `/api/admin/announcements/${id}`, processedData);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/announcements'] });
      setIsEditDialogOpen(false);
      setSelectedAnnouncement(null);
      form.reset();
      toast({ description: "Announcement updated successfully" });
    },
    onError: () => {
      toast({ description: "Failed to update announcement", variant: "destructive" });
    },
  });

  // Archive announcement mutation
  const archiveMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/admin/announcements/${id}/archive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('Failed to archive announcement');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/announcements'] });
      toast({ description: "Announcement archived successfully" });
    },
    onError: () => {
      toast({ description: "Failed to archive announcement", variant: "destructive" });
    },
  });

  // Delete announcement mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/admin/announcements/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('Failed to delete announcement');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/announcements'] });
      toast({ description: "Announcement deleted successfully" });
    },
    onError: () => {
      toast({ description: "Failed to delete announcement", variant: "destructive" });
    },
  });

  const form = useForm<z.infer<typeof announcementFormSchema>>({
    resolver: zodResolver(announcementFormSchema),
    defaultValues: {
      title: "",
      message: "",
      type: "banner",
      style: "top_banner",
      status: "draft",
      targetAudience: "all_users",
      displayOrder: 0,
      isDismissible: true,
      ctaText: "",
      ctaUrl: "",
      targetUserIds: "",
      targetRoles: "",
    },
  });

  const onSubmit = (data: z.infer<typeof announcementFormSchema>) => {
    if (selectedAnnouncement) {
      updateMutation.mutate({ id: selectedAnnouncement.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (announcement: Announcement) => {
    setSelectedAnnouncement(announcement);
    form.reset({
      title: announcement.title,
      message: announcement.message,
      type: announcement.type,
      style: announcement.style || "top_banner",
      status: announcement.status,
      targetAudience: announcement.targetAudience,
      displayOrder: announcement.displayOrder,
      isDismissible: announcement.isDismissible,
      ctaText: announcement.ctaText || "",
      ctaUrl: announcement.ctaUrl || "",
      targetUserIds: announcement.targetUserIds?.join(', ') || "",
      targetRoles: announcement.targetRoles?.join(', ') || "",
    });
    setIsEditDialogOpen(true);
  };

  const handleCreate = () => {
    setSelectedAnnouncement(null);
    form.reset({
      title: "",
      message: "",
      type: "banner",
      style: "top_banner",
      status: "draft",
      targetAudience: "all_users",
      displayOrder: 0,
      isDismissible: true,
      ctaText: "",
      ctaUrl: "",
      targetUserIds: "",
      targetRoles: "",
    });
    setIsCreateDialogOpen(true);
  };

  const filteredAnnouncements = announcements.filter((announcement: Announcement) => {
    if (selectedTab === "all") return true;
    return announcement.status === selectedTab;
  });

  const getStatusBadge = (status: string) => {
    const variants = {
      draft: "secondary",
      active: "default",
      archived: "outline",
    } as const;
    return <Badge variant={variants[status as keyof typeof variants]}>{status}</Badge>;
  };

  const getTypeBadge = (type: string) => {
    const colors = {
      banner: "bg-blue-100 text-blue-800",
      popup: "bg-yellow-100 text-yellow-800",
      feed: "bg-green-100 text-green-800",
      highlight: "bg-purple-100 text-purple-800",
    };
    return <span className={`px-2 py-1 rounded-full text-xs ${colors[type as keyof typeof colors]}`}>{type}</span>;
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center gap-4 mb-6">
          <BackButton />
          <h1 className="text-3xl font-bold">Announcements Management</h1>
        </div>
        <div className="text-center">Loading announcements...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center gap-4 mb-6">
          <BackButton />
          <h1 className="text-3xl font-bold">Announcements Management</h1>
        </div>
        <div className="text-center text-red-600">Error loading announcements</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <BackButton />
          <div>
            <h1 className="text-3xl font-bold">Announcements Management</h1>
            <p className="text-gray-600">Create and manage platform announcements</p>
          </div>
        </div>
        <Button onClick={handleCreate} className="flex items-center gap-2">
          <PlusCircle className="h-4 w-4" />
          Create Announcement
        </Button>
      </div>

      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="all">All ({announcements.length})</TabsTrigger>
          <TabsTrigger value="active">
            Active ({announcements.filter((a: Announcement) => a.status === 'active').length})
          </TabsTrigger>
          <TabsTrigger value="draft">
            Draft ({announcements.filter((a: Announcement) => a.status === 'draft').length})
          </TabsTrigger>
          <TabsTrigger value="archived">
            Archived ({announcements.filter((a: Announcement) => a.status === 'archived').length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid gap-4">
        {filteredAnnouncements.map((announcement: Announcement) => (
          <Card key={announcement.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <CardTitle className="text-lg">{announcement.title}</CardTitle>
                    {getStatusBadge(announcement.status)}
                    {getTypeBadge(announcement.type)}
                  </div>
                  <CardDescription className="line-clamp-2">
                    {announcement.message}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(announcement)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => archiveMutation.mutate(announcement.id)}
                    disabled={announcement.status === 'archived'}
                  >
                    <Archive className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => deleteMutation.mutate(announcement.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-gray-500" />
                  <span>Target: {announcement.targetAudience.replace('_', ' ')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-gray-500" />
                  <span>Views: {announcement.viewCount}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-gray-500" />
                  <span>Clicks: {announcement.clickCount}</span>
                </div>
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-gray-500" />
                  <span>Dismissed: {announcement.dismissCount}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={isCreateDialogOpen || isEditDialogOpen} onOpenChange={(open) => {
        setIsCreateDialogOpen(false);
        setIsEditDialogOpen(false);
        if (!open) setSelectedAnnouncement(null);
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedAnnouncement ? 'Edit Announcement' : 'Create New Announcement'}
            </DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input placeholder="Announcement title" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="message"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Message</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Announcement message" 
                          className="min-h-[100px]"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="banner">Banner</SelectItem>
                          <SelectItem value="popup">Popup</SelectItem>
                          <SelectItem value="feed">Feed/Card</SelectItem>
                          <SelectItem value="highlight">Highlight</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="style"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Style</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select style" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="top_banner">Top Banner</SelectItem>
                          <SelectItem value="carousel_banner">Carousel Banner</SelectItem>
                          <SelectItem value="centered_popup">Centered Popup</SelectItem>
                          <SelectItem value="bottom_corner_toast">Bottom Corner Toast</SelectItem>
                          <SelectItem value="news_feed_section">News Feed Section</SelectItem>
                          <SelectItem value="side_panel_news">Side Panel News</SelectItem>
                          <SelectItem value="ticker">Ticker</SelectItem>
                          <SelectItem value="spotlight">Spotlight</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="targetAudience"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Target Audience</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select audience" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="all_users">All Users</SelectItem>
                          <SelectItem value="all_creators">All Creators</SelectItem>
                          <SelectItem value="both">Both Users & Creators</SelectItem>
                          <SelectItem value="specific_users">Specific Users</SelectItem>
                          <SelectItem value="specific_roles">Specific Roles</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="displayOrder"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Display Order</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          placeholder="0" 
                          {...field}
                          onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {form.watch('targetAudience') === 'specific_users' && (
                  <FormField
                    control={form.control}
                    name="targetUserIds"
                    render={({ field }) => (
                      <FormItem className="col-span-2">
                        <FormLabel>Target User IDs (comma-separated)</FormLabel>
                        <FormControl>
                          <Input placeholder="user1, user2, user3" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                {form.watch('targetAudience') === 'specific_roles' && (
                  <FormField
                    control={form.control}
                    name="targetRoles"
                    render={({ field }) => (
                      <FormItem className="col-span-2">
                        <FormLabel>Target Roles (comma-separated)</FormLabel>
                        <FormControl>
                          <Input placeholder="admin, creator, user" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="ctaText"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CTA Text (optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="Learn More" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="ctaUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CTA URL (optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="https://example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="isDismissible"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 col-span-2">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">Dismissible</FormLabel>
                        <div className="text-sm text-gray-600">
                          Allow users to dismiss this announcement
                        </div>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => {
                    setIsCreateDialogOpen(false);
                    setIsEditDialogOpen(false);
                    setSelectedAnnouncement(null);
                  }}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending 
                    ? 'Saving...' 
                    : selectedAnnouncement ? 'Update' : 'Create'
                  }
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}