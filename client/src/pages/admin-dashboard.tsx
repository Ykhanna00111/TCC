import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Shield, Check, X, Clock, BarChart3, History, AlertTriangle, Bell, LogOut, UserPlus, TrendingUp, Users, Plus, Briefcase, BookOpen, FileText, Calendar, Newspaper, Trash2, Edit } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Link, useLocation } from "wouter";
import { useAuth } from '@/hooks/useAuth';
import type { User } from "@shared/schema";

type LiveRegistrationStats = {
  todayUserRegistrations: number;
  todayCreatorRegistrations: number;
  totalUsers: number;
  totalCreators: number;
  totalRegistrations: number;
};

type RecentRegistration = Pick<User, "id" | "email" | "username" | "role"> & {
  createdAt: string;
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('pending');
  const [selectedContent, setSelectedContent] = useState<any>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  // Creator-style filter states
  const [jobWorkType, setJobWorkType] = useState("");
  const [courseCategory, setCourseCategory] = useState("");
  const [contentType, setContentType] = useState("");
  const [eventType, setEventType] = useState("");
  const [newsFormOpen, setNewsFormOpen] = useState(false);
  const [editingNews, setEditingNews] = useState<any>(null);
  const [newsForm, setNewsForm] = useState({
    title: '', description: '', content: '', category: 'tech',
    imageUrl: '', author: '', sourceUrl: '', externalLink: '', isBreaking: false,
    isPublished: false,
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const handleLogout = async () => {
    try {
      await apiRequest('POST', '/api/auth/logout', {});
      queryClient.clear();
      window.location.href = '/';
    } catch (error) {
      toast({
        title: 'Logout Failed',
        description: 'Failed to logout. Please try again.',
        variant: 'destructive',
      });
    }
  };

  // Fetch pending content
  const { data: pendingContent, isLoading: pendingLoading } = useQuery({
    queryKey: ['/api/admin/pending-content'],
    enabled: activeTab === 'pending',
  });

  // Fetch moderation stats
  const { data: moderationStats, isLoading: statsLoading } = useQuery({
    queryKey: ['/api/admin/moderation-stats'],
    enabled: activeTab === 'stats',
  });

  // Fetch live registration stats
  const { data: liveStats, isLoading: liveStatsLoading } = useQuery<LiveRegistrationStats>({
    queryKey: ['/api/admin/live-registration-stats'],
    enabled: activeTab === 'stats',
    refetchInterval: 30000, // Refresh every 30 seconds for live data
  });

  // Fetch recent registrations
  const { data: recentRegistrations, isLoading: recentLoading } = useQuery<RecentRegistration[]>({
    queryKey: ['/api/admin/recent-registrations'],
    enabled: activeTab === 'stats',
    refetchInterval: 60000, // Refresh every minute
  });

  // Fetch moderation history
  const { data: moderationHistory, isLoading: historyLoading } = useQuery({
    queryKey: ['/api/admin/moderation-history'],
    enabled: activeTab === 'history',
  });

  const { data: allNews, isLoading: newsLoading } = useQuery({
    queryKey: ['/api/news'],
    enabled: activeTab === 'news',
  });

  const createNewsMutation = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest('POST', '/api/news', data);
    },
    onSuccess: (_result, submittedNews) => {
      queryClient.invalidateQueries({ queryKey: ['/api/news'] });
      toast({
        title: 'News Created',
        description: submittedNews.isPublished
          ? 'News article published successfully.'
          : 'News article saved as an unpublished draft.',
      });
      resetNewsForm();
    },
    onError: () => {
      toast({ title: 'Error', description: 'Failed to create news.', variant: 'destructive' });
    },
  });

  const updateNewsMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      await apiRequest('PUT', `/api/news/${id}`, data);
    },
    onSuccess: (_result, { data }) => {
      queryClient.invalidateQueries({ queryKey: ['/api/news'] });
      toast({
        title: 'News Updated',
        description: data.isPublished
          ? 'News article published successfully.'
          : 'News article saved as an unpublished draft.',
      });
      resetNewsForm();
    },
    onError: () => {
      toast({ title: 'Error', description: 'Failed to update news.', variant: 'destructive' });
    },
  });

  const deleteNewsMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest('DELETE', `/api/news/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/news'] });
      toast({ title: 'News Deleted', description: 'News article removed successfully.' });
    },
    onError: () => {
      toast({ title: 'Error', description: 'Failed to delete news.', variant: 'destructive' });
    },
  });

  const resetNewsForm = () => {
    setNewsFormOpen(false);
    setEditingNews(null);
    setNewsForm({
      title: '', description: '', content: '', category: 'tech',
      imageUrl: '', author: '', sourceUrl: '', externalLink: '', isBreaking: false,
      isPublished: false,
    });
  };

  const openEditNews = (item: any) => {
    setEditingNews(item);
    setNewsForm({
      title: item.title || '',
      description: item.description || '',
      content: item.content || '',
      category: item.category || 'tech',
      imageUrl: item.imageUrl || '',
      author: item.author || '',
      sourceUrl: item.sourceUrl || '',
      externalLink: item.externalLink || '',
      isBreaking: item.isBreaking || false,
      isPublished: item.isPublished === true,
    });
    setNewsFormOpen(true);
  };

  const handleNewsSubmit = () => {
    if (!newsForm.title || !newsForm.description || !newsForm.content) {
      toast({ title: 'Validation Error', description: 'Title, description and content are required.', variant: 'destructive' });
      return;
    }
    if (editingNews) {
      updateNewsMutation.mutate({ id: editingNews.id, data: newsForm });
    } else {
      createNewsMutation.mutate(newsForm);
    }
  };

  // Approve content mutation
  const approveMutation = useMutation({
    mutationFn: async ({ contentType, contentId }: { contentType: string; contentId: number }) => {
      return await apiRequest('POST', '/api/admin/approve-content', { contentType, contentId });
    },
    onSuccess: () => {
      toast({
        title: 'Content Approved',
        description: 'Content has been successfully approved and is now visible to users.',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pending-content'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/moderation-stats'] });
    },
    onError: (error) => {
      toast({
        title: 'Approval Failed',
        description: 'Failed to approve content. Please try again.',
        variant: 'destructive',
      });
    },
  });

  // Reject content mutation
  const rejectMutation = useMutation({
    mutationFn: async ({ contentType, contentId, rejectionReason }: { contentType: string; contentId: number; rejectionReason: string }) => {
      return await apiRequest('POST', '/api/admin/reject-content', { contentType, contentId, rejectionReason });
    },
    onSuccess: () => {
      toast({
        title: 'Content Rejected',
        description: 'Content has been rejected and the creator has been notified.',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pending-content'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/moderation-stats'] });
      setRejectDialogOpen(false);
      setRejectionReason('');
      setSelectedContent(null);
    },
    onError: (error) => {
      toast({
        title: 'Rejection Failed',
        description: 'Failed to reject content. Please try again.',
        variant: 'destructive',
      });
    },
  });

  const handleApprove = (contentType: string, contentId: number) => {
    approveMutation.mutate({ contentType, contentId });
  };

  const handleReject = (item: any) => {
    setSelectedContent(item);
    setRejectDialogOpen(true);
  };

  const confirmReject = () => {
    if (selectedContent && rejectionReason.trim()) {
      rejectMutation.mutate({
        contentType: selectedContent.contentType,
        contentId: selectedContent.id,
        rejectionReason: rejectionReason.trim(),
      });
    }
  };


  const getContentTypeColor = (type: string) => {
    const colors = {
      job: 'bg-blue-500',
      course: 'bg-green-500',
      content: 'bg-purple-500',
      event: 'bg-orange-500',
    };
    return colors[type as keyof typeof colors] || 'bg-gray-500';
  };

  const getStatusColor = (status: string) => {
    const colors = {
      pending: 'bg-yellow-500',
      approved: 'bg-green-500',
      rejected: 'bg-red-500',
    };
    return colors[status as keyof typeof colors] || 'bg-gray-500';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <main className="min-h-screen bg-background px-gutter py-section text-foreground">
      <div className="mx-auto max-w-wide">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-primary" aria-hidden="true" />
            <div>
              <h1 className="text-page-title">
                CyberConnect Administration
              </h1>
              <p className="text-muted-foreground">Content moderation and platform management</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" className="flex items-center gap-2" asChild>
              <Link href="/admin/announcements">
                <Bell className="h-4 w-4" />
                Manage Announcements
              </Link>
            </Button>
            <Button variant="outline" className="flex items-center gap-2" asChild>
              <Link href="/admin/organization-evidence">
                <Shield className="h-4 w-4" />
                Organization evidence
              </Link>
            </Button>
            <Button 
              onClick={handleLogout}
              variant="outline" 
              className="flex items-center gap-2"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-2 border-border bg-muted sm:grid-cols-3 lg:grid-cols-5">
            <TabsTrigger value="pending" className="flex items-center gap-2" data-testid="tab-pending">
              <Clock className="h-4 w-4" />
              Pending
            </TabsTrigger>
            <TabsTrigger value="create" className="flex items-center gap-2" data-testid="tab-create">
              <Plus className="h-4 w-4" />
              Create
            </TabsTrigger>
            <TabsTrigger value="news" className="flex items-center gap-2" data-testid="tab-news">
              <Newspaper className="h-4 w-4" />
              News
            </TabsTrigger>
            <TabsTrigger value="stats" className="flex items-center gap-2" data-testid="tab-stats">
              <BarChart3 className="h-4 w-4" />
              Stats
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-2" data-testid="tab-history">
              <History className="h-4 w-4" />
              History
            </TabsTrigger>
          </TabsList>

          {/* Pending Content Tab */}
          <TabsContent value="pending" className="space-y-4">
            {pendingLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                <p className="text-gray-400 mt-2">Loading pending content...</p>
              </div>
            ) : pendingContent && Array.isArray(pendingContent) && pendingContent.length > 0 ? (
              <div className="grid gap-4">
                {pendingContent.map((item: any) => (
                  <Card key={`${item.contentType}-${item.id}`} className="bg-gray-900 border-gray-700">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Badge className={`${getContentTypeColor(item.contentType)} text-white`}>
                            {item.contentType.toUpperCase()}
                          </Badge>
                          <Badge variant="outline" className="text-yellow-400 border-yellow-400">
                            <Clock className="h-3 w-3 mr-1" />
                            PENDING
                          </Badge>
                        </div>
                        <div className="text-sm text-gray-400">
                          {formatDate(item.createdAt)}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                        <p className="text-gray-300 text-sm line-clamp-3">{item.description}</p>
                      </div>
                      
                      {/* Content-specific details */}
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {item.contentType === 'job' && (
                          <>
                            <div>
                              <span className="text-gray-400">Company:</span>
                              <span className="text-white ml-2">{item.company}</span>
                            </div>
                            <div>
                              <span className="text-gray-400">Location:</span>
                              <span className="text-white ml-2">{item.location}</span>
                            </div>
                          </>
                        )}
                        {item.contentType === 'course' && (
                          <>
                            <div>
                              <span className="text-gray-400">Level:</span>
                              <span className="text-white ml-2">{item.level}</span>
                            </div>
                            <div>
                              <span className="text-gray-400">Price:</span>
                              <span className="text-white ml-2">
                                {item.isFree ? 'Free' : `$${item.price}`}
                              </span>
                            </div>
                          </>
                        )}
                        {item.contentType === 'event' && (
                          <>
                            <div>
                              <span className="text-gray-400">Type:</span>
                              <span className="text-white ml-2">{item.type}</span>
                            </div>
                            <div>
                              <span className="text-gray-400">Date:</span>
                              <span className="text-white ml-2">{formatDate(item.startDate)}</span>
                            </div>
                          </>
                        )}
                        {item.contentType === 'content' && (
                          <>
                            <div>
                              <span className="text-gray-400">Type:</span>
                              <span className="text-white ml-2">{item.type}</span>
                            </div>
                            <div>
                              <span className="text-gray-400">Category:</span>
                              <span className="text-white ml-2">{item.category}</span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex gap-3 pt-3">
                        <Button
                          onClick={() => handleApprove(item.contentType, item.id)}
                          disabled={approveMutation.isPending}
                          className="bg-green-600 hover:bg-green-700 text-white flex items-center gap-2"
                        >
                          <Check className="h-4 w-4" />
                          Approve
                        </Button>
                        <Button
                          onClick={() => handleReject(item)}
                          disabled={rejectMutation.isPending}
                          variant="destructive"
                          className="flex items-center gap-2"
                        >
                          <X className="h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="text-center py-8">
                  <Check className="h-12 w-12 text-green-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">All Caught Up!</h3>
                  <p className="text-gray-400">No pending content to review at this time.</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Create Content Tab */}
          <TabsContent value="create" className="space-y-6">
            <h2 className="text-2xl font-bold text-white mb-6">Admin Content Creation</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Post a Job */}
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center">
                    <Briefcase className="w-5 h-5 mr-2 text-green-400" />
                    Post a Job
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Share cybersecurity job opportunities
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Select value={jobWorkType} onValueChange={setJobWorkType}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Select work type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="remote">Remote</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                      <SelectItem value="onsite">Onsite</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    className="w-full bg-green-600 hover:bg-green-700"
                    onClick={() => {
                      const params = jobWorkType ? `?workType=${jobWorkType}` : '';
                      window.location.href = `/create-job${params}`;
                    }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Job Posting
                  </Button>
                </CardContent>
              </Card>

              {/* New Course */}
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center">
                    <BookOpen className="w-5 h-5 mr-2 text-blue-400" />
                    New Course
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Create educational cybersecurity courses
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Select value={courseCategory} onValueChange={setCourseCategory}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Network Security">Network Security</SelectItem>
                      <SelectItem value="Penetration Testing">Penetration Testing</SelectItem>
                      <SelectItem value="Incident Response">Incident Response</SelectItem>
                      <SelectItem value="Malware Analysis">Malware Analysis</SelectItem>
                      <SelectItem value="Web Security">Web Security</SelectItem>
                      <SelectItem value="Cryptography">Cryptography</SelectItem>
                      <SelectItem value="Digital Forensics">Digital Forensics</SelectItem>
                      <SelectItem value="Cloud Security">Cloud Security</SelectItem>
                      <SelectItem value="Mobile Security">Mobile Security</SelectItem>
                      <SelectItem value="IoT Security">IoT Security</SelectItem>
                      <SelectItem value="DevSecOps">DevSecOps</SelectItem>
                      <SelectItem value="Risk Management">Risk Management</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    onClick={() => {
                      const params = courseCategory ? `?category=${courseCategory}` : '';
                      window.location.href = `/create-course${params}`;
                    }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Course
                  </Button>
                </CardContent>
              </Card>

              {/* Content Generation */}
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center">
                    <FileText className="w-5 h-5 mr-2 text-purple-400" />
                    Content Generation
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Share articles, writeups, and educational content
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Select value={contentType} onValueChange={setContentType}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Select content type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="research-paper">Research Papers</SelectItem>
                      <SelectItem value="article">Articles</SelectItem>
                      <SelectItem value="writeup">Writeups</SelectItem>
                      <SelectItem value="walkthrough">Walkthroughs</SelectItem>
                      <SelectItem value="video">Videos</SelectItem>
                      <SelectItem value="lab">Labs</SelectItem>
                      <SelectItem value="promotion">Promotions</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    className="w-full bg-purple-600 hover:bg-purple-700"
                    onClick={() => {
                      const params = contentType ? `?type=${contentType}` : '';
                      window.location.href = `/create-content${params}`;
                    }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Content
                  </Button>
                </CardContent>
              </Card>

              {/* Host an Event */}
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center">
                    <Calendar className="w-5 h-5 mr-2 text-orange-400" />
                    Host an Event
                  </CardTitle>
                  <CardDescription className="text-gray-400">
                    Organize CTFs, conferences, and workshops
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Select value={eventType} onValueChange={setEventType}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Select event type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hackathon">Hackathon</SelectItem>
                      <SelectItem value="ctf">CTF</SelectItem>
                      <SelectItem value="bug-bounty">Bug Bounty</SelectItem>
                      <SelectItem value="conference">Conference</SelectItem>
                      <SelectItem value="webinar">Webinar</SelectItem>
                      <SelectItem value="workshop">Workshop</SelectItem>
                      <SelectItem value="networking">Networking</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    className="w-full bg-orange-600 hover:bg-orange-700"
                    onClick={() => {
                      const params = eventType ? `?type=${eventType}` : '';
                      window.location.href = `/create-event${params}`;
                    }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Event
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* News Management Tab */}
          <TabsContent value="news" className="space-y-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="text-2xl font-bold text-white">News Management</h2>
              <Button
                className="bg-green-600"
                onClick={() => { resetNewsForm(); setNewsFormOpen(true); }}
                data-testid="button-create-news"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add News Article
              </Button>
            </div>

            {newsFormOpen && (
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white">
                    {editingNews ? 'Edit News Article' : 'Create News Article'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-white">Title *</Label>
                      <Input
                        value={newsForm.title}
                        onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
                        className="bg-gray-700 border-gray-600 text-white mt-1"
                        placeholder="Article title"
                        data-testid="input-news-title"
                      />
                    </div>
                    <div>
                      <Label className="text-white">Category *</Label>
                      <Select value={newsForm.category} onValueChange={(v) => setNewsForm({ ...newsForm, category: v })}>
                        <SelectTrigger className="bg-gray-700 border-gray-600 text-white mt-1" data-testid="select-news-category">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="breaking">Breaking</SelectItem>
                          <SelectItem value="tech">Technology</SelectItem>
                          <SelectItem value="policy">Policy</SelectItem>
                          <SelectItem value="research">Research</SelectItem>
                          <SelectItem value="alert">Alert</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label className="text-white">Description *</Label>
                    <Textarea
                      value={newsForm.description}
                      onChange={(e) => setNewsForm({ ...newsForm, description: e.target.value })}
                      className="bg-gray-700 border-gray-600 text-white mt-1"
                      placeholder="Brief description"
                      rows={2}
                      data-testid="input-news-description"
                    />
                  </div>
                  <div>
                    <Label className="text-white">Content *</Label>
                    <Textarea
                      value={newsForm.content}
                      onChange={(e) => setNewsForm({ ...newsForm, content: e.target.value })}
                      className="bg-gray-700 border-gray-600 text-white mt-1"
                      placeholder="Full article content"
                      rows={6}
                      data-testid="input-news-content"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-white">Author</Label>
                      <Input
                        value={newsForm.author}
                        onChange={(e) => setNewsForm({ ...newsForm, author: e.target.value })}
                        className="bg-gray-700 border-gray-600 text-white mt-1"
                        placeholder="Author name"
                        data-testid="input-news-author"
                      />
                    </div>
                    <div>
                      <Label className="text-white">Image URL</Label>
                      <Input
                        value={newsForm.imageUrl}
                        onChange={(e) => setNewsForm({ ...newsForm, imageUrl: e.target.value })}
                        className="bg-gray-700 border-gray-600 text-white mt-1"
                        placeholder="https://example.com/image.jpg"
                        data-testid="input-news-image"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-white">Source URL</Label>
                      <Input
                        value={newsForm.sourceUrl}
                        onChange={(e) => setNewsForm({ ...newsForm, sourceUrl: e.target.value })}
                        className="bg-gray-700 border-gray-600 text-white mt-1"
                        placeholder="https://source.com/article"
                        data-testid="input-news-source"
                      />
                    </div>
                    <div>
                      <Label className="text-white">External Link</Label>
                      <Input
                        value={newsForm.externalLink}
                        onChange={(e) => setNewsForm({ ...newsForm, externalLink: e.target.value })}
                        className="bg-gray-700 border-gray-600 text-white mt-1"
                        placeholder="https://external.com/full-article"
                        data-testid="input-news-external-link"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newsForm.isBreaking}
                      onChange={(e) => setNewsForm({ ...newsForm, isBreaking: e.target.checked })}
                      className="rounded"
                      data-testid="checkbox-news-breaking"
                    />
                    <Label className="text-white">Mark as Breaking News</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newsForm.isPublished}
                      onChange={(e) => setNewsForm({ ...newsForm, isPublished: e.target.checked })}
                      className="rounded"
                      data-testid="checkbox-news-published"
                    />
                    <Label className="text-white">Publish this article</Label>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    <Button
                      className="bg-green-600"
                      onClick={handleNewsSubmit}
                      disabled={createNewsMutation.isPending || updateNewsMutation.isPending}
                      data-testid="button-submit-news"
                    >
                      {createNewsMutation.isPending || updateNewsMutation.isPending
                        ? 'Saving...'
                        : editingNews ? 'Save Changes' : newsForm.isPublished ? 'Publish Article' : 'Save Draft'}
                    </Button>
                    <Button variant="outline" className="border-gray-600 text-gray-300" onClick={resetNewsForm} data-testid="button-cancel-news">
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {newsLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                <p className="text-gray-400 mt-2">Loading news...</p>
              </div>
            ) : allNews && Array.isArray(allNews) && allNews.length > 0 ? (
              <div className="grid gap-4">
                {(allNews as any[]).map((item: any) => (
                  <Card key={item.id} className="bg-gray-900 border-gray-700" data-testid={`card-news-${item.id}`}>
                    <CardContent className="pt-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                            {item.isBreaking && <Badge className="bg-red-500 text-white">BREAKING</Badge>}
                            <Badge
                              variant="outline"
                              className={item.isPublished
                                ? 'text-green-400 border-green-600'
                                : 'text-yellow-400 border-yellow-600'}
                            >
                              {item.isPublished ? 'Published' : 'Unpublished draft'}
                            </Badge>
                            <Badge variant="outline" className="text-gray-400 border-gray-600">{item.category}</Badge>
                          </div>
                          <p className="text-gray-400 text-sm line-clamp-2 mb-2">{item.description}</p>
                          <div className="flex items-center gap-4 text-xs text-gray-500 flex-wrap">
                            {item.author && <span>By {item.author}</span>}
                            <span>{item.views || 0} views</span>
                            <span>{item.likes || 0} likes</span>
                            {item.createdAt && <span>{new Date(item.createdAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEditNews(item)}
                            data-testid={`button-edit-news-${item.id}`}
                          >
                            <Edit className="h-4 w-4 text-blue-400" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteNewsMutation.mutate(item.id)}
                            disabled={deleteNewsMutation.isPending}
                            data-testid={`button-delete-news-${item.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-400" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="text-center py-8">
                  <Newspaper className="h-12 w-12 text-gray-600 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">No News Articles</h3>
                  <p className="text-gray-400">Click "Add News Article" to create your first news post.</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Statistics Tab */}
          <TabsContent value="stats" className="space-y-6">
            {/* Live Registration Tracking */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-green-400" />
                Live Registration Tracking
              </h3>
              
              {liveStatsLoading ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                  <p className="text-gray-400 mt-2">Loading live statistics...</p>
                </div>
              ) : liveStats ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <Card className="bg-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-blue-200">Today's Users</p>
                          <p className="text-2xl font-bold text-white">{liveStats.todayUserRegistrations}</p>
                        </div>
                        <UserPlus className="h-8 w-8 text-blue-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-purple-200">Today's Creators</p>
                          <p className="text-2xl font-bold text-white">{liveStats.todayCreatorRegistrations}</p>
                        </div>
                        <UserPlus className="h-8 w-8 text-purple-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-green-200">Total Users</p>
                          <p className="text-2xl font-bold text-white">{liveStats.totalUsers}</p>
                        </div>
                        <Users className="h-8 w-8 text-green-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-orange-200">Total Creators</p>
                          <p className="text-2xl font-bold text-white">{liveStats.totalCreators}</p>
                        </div>
                        <Users className="h-8 w-8 text-orange-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-gray-200">Today Total</p>
                          <p className="text-2xl font-bold text-white">{liveStats.totalRegistrations}</p>
                        </div>
                        <TrendingUp className="h-8 w-8 text-gray-300" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="text-center py-8">
                    <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-white mb-2">No Live Data Available</h3>
                    <p className="text-gray-400">Live registration data is not available at this time.</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Recent Registrations */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Clock className="h-5 w-5 text-blue-400" />
                Recent Registrations (Last 24 Hours)
              </h3>
              
              {recentLoading ? (
                <div className="text-center py-4">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-400 mx-auto"></div>
                  <p className="text-gray-400 mt-2">Loading recent registrations...</p>
                </div>
              ) : recentRegistrations && recentRegistrations.length > 0 ? (
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="space-y-3 max-h-64 overflow-y-auto">
                      {recentRegistrations.map((user) => (
                        <div key={user.id} className="flex items-center justify-between p-3 bg-gray-800 rounded-lg">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-foreground">
                              <span className="text-white text-sm font-semibold">
                                {(user.username || user.email || "").charAt(0).toUpperCase()}
                              </span>
                            </div>
                            <div>
                              <p className="text-white font-medium">{user.username || user.email}</p>
                              <p className="text-gray-400 text-sm">{user.email}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <Badge className={user.role === 'creator' ? 'bg-purple-600' : 'bg-blue-600'}>
                              {user.role}
                            </Badge>
                            <p className="text-gray-400 text-xs mt-1">
                              {new Date(user.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="text-center py-8">
                    <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-white mb-2">No Recent Registrations</h3>
                    <p className="text-gray-400">No new registrations in the last 24 hours.</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Moderation Statistics */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-orange-400" />
                Moderation Statistics
              </h3>
              
              {statsLoading ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-400 mx-auto"></div>
                  <p className="text-gray-400 mt-2">Loading moderation statistics...</p>
                </div>
              ) : moderationStats ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {Object.entries(moderationStats).map(([key, stats]: [string, any]) => {
                    if (key === 'totalPending') {
                      return (
                        <Card key={key} className="bg-gray-900 border-gray-700">
                          <CardHeader className="pb-3">
                            <CardTitle className="text-lg text-white flex items-center gap-2">
                              <AlertTriangle className="h-5 w-5 text-yellow-400" />
                              Total Pending
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="text-3xl font-bold text-yellow-400">{stats}</div>
                          </CardContent>
                        </Card>
                      );
                    }
                    
                    return (
                      <Card key={key} className="bg-gray-900 border-gray-700">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-lg text-white capitalize">
                            {key === 'jobs' ? 'Jobs' : key}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-gray-400">Pending:</span>
                            <span className="text-yellow-400 font-semibold">{stats.pending}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">Approved:</span>
                            <span className="text-green-400 font-semibold">{stats.approved}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">Rejected:</span>
                            <span className="text-red-400 font-semibold">{stats.rejected}</span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="text-center py-8">
                    <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-white mb-2">No Statistics Available</h3>
                    <p className="text-gray-400">Statistics data is not available at this time.</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history" className="space-y-4">
            {historyLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                <p className="text-gray-400 mt-2">Loading moderation history...</p>
              </div>
            ) : moderationHistory && Array.isArray(moderationHistory) && moderationHistory.length > 0 ? (
              <div className="grid gap-4">
                {moderationHistory.map((action: any) => (
                  <Card key={action.id} className="bg-gray-900 border-gray-700">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Badge className={`${getContentTypeColor(action.contentType)} text-white`}>
                            {action.contentType.toUpperCase()}
                          </Badge>
                          <Badge className={`${getStatusColor(action.newStatus)} text-white`}>
                            {action.newStatus.toUpperCase()}
                          </Badge>
                          <span className="text-white font-medium">{action.contentTitle}</span>
                        </div>
                        <div className="text-sm text-gray-400">
                          {formatDate(action.createdAt)}
                        </div>
                      </div>
                      {action.rejectionReason && (
                        <div className="mt-3 p-3 bg-red-900/20 border border-red-800 rounded">
                          <p className="text-red-300 text-sm">
                            <strong>Rejection Reason:</strong> {action.rejectionReason}
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="text-center py-8">
                  <History className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">No History</h3>
                  <p className="text-gray-400">No moderation actions have been taken yet.</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        {/* Reject Content Dialog */}
        <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
          <DialogContent className="bg-gray-900 border-gray-700 text-white">
            <DialogHeader>
              <DialogTitle>Reject Content</DialogTitle>
              <DialogDescription className="text-gray-400">
                Please provide a reason for rejecting this content. This will be sent to the creator.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="rejection-reason" className="text-white">Rejection Reason</Label>
                <Textarea
                  id="rejection-reason"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Please explain why this content is being rejected..."
                  className="bg-gray-800 border-gray-600 text-white placeholder-gray-400 mt-2"
                  rows={4}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setRejectDialogOpen(false);
                  setRejectionReason('');
                  setSelectedContent(null);
                }}
                className="border-gray-600 text-gray-300 hover:bg-gray-800"
              >
                Cancel
              </Button>
              <Button
                onClick={confirmReject}
                disabled={!rejectionReason.trim() || rejectMutation.isPending}
                variant="destructive"
                className="flex items-center gap-2"
              >
                <X className="h-4 w-4" />
                Reject Content
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}