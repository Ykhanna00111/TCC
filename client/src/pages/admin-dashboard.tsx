import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Shield, Check, X, Clock, BarChart3, History, AlertTriangle, Bell, LogOut, UserPlus, TrendingUp, Users, Plus, Briefcase, BookOpen, FileText, Calendar } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Link, useLocation } from "wouter";
import { useAuth } from '@/hooks/useAuth';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('pending');
  const [selectedContent, setSelectedContent] = useState<any>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [createType, setCreateType] = useState('job'); // job, course, content, event
  const [formData, setFormData] = useState<any>({});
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
  const { data: liveStats, isLoading: liveStatsLoading } = useQuery({
    queryKey: ['/api/admin/live-registration-stats'],
    enabled: activeTab === 'stats',
    refetchInterval: 30000, // Refresh every 30 seconds for live data
  });

  // Fetch recent registrations
  const { data: recentRegistrations, isLoading: recentLoading } = useQuery({
    queryKey: ['/api/admin/recent-registrations'],
    enabled: activeTab === 'stats',
    refetchInterval: 60000, // Refresh every minute
  });

  // Fetch moderation history
  const { data: moderationHistory, isLoading: historyLoading } = useQuery({
    queryKey: ['/api/admin/moderation-history'],
    enabled: activeTab === 'history',
  });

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

  // Create content mutations
  const createJobMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/jobs", data),
    onSuccess: () => {
      toast({ title: "Success!", description: "Job created successfully" });
      setFormData({});
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create job", variant: "destructive" });
    },
  });

  const createCourseMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/courses", data),
    onSuccess: () => {
      toast({ title: "Success!", description: "Course created successfully" });
      setFormData({});
      queryClient.invalidateQueries({ queryKey: ["/api/courses"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create course", variant: "destructive" });
    },
  });

  const createContentMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/content", data),
    onSuccess: () => {
      toast({ title: "Success!", description: "Content created successfully" });
      setFormData({});
      queryClient.invalidateQueries({ queryKey: ["/api/content"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create content", variant: "destructive" });
    },
  });

  const createEventMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/events", data),
    onSuccess: () => {
      toast({ title: "Success!", description: "Event created successfully" });
      setFormData({});
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create event", variant: "destructive" });
    },
  });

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
    <div className="min-h-screen bg-black text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-green-400" />
            <div>
              <h1 className="text-3xl font-bold">
                <span className="text-white">Cyber</span>
                <span className="text-green-400">InfoSec</span> Admin Dashboard
              </h1>
              <p className="text-gray-400">Content moderation and platform management</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/admin/announcements">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2">
                <Bell className="h-4 w-4" />
                Manage Announcements
              </Button>
            </Link>
            <Button 
              onClick={handleLogout}
              variant="outline" 
              className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white flex items-center gap-2"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-4 bg-gray-800 border-gray-700">
            <TabsTrigger value="pending" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Pending Review
            </TabsTrigger>
            <TabsTrigger value="create" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Create Content
            </TabsTrigger>
            <TabsTrigger value="stats" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Statistics
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-2">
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <Card 
                className={`cursor-pointer transition-all ${createType === 'job' ? 'bg-blue-900 border-blue-600' : 'bg-gray-900 border-gray-700 hover:border-blue-600'}`}
                onClick={() => setCreateType('job')}
              >
                <CardContent className="p-4 text-center">
                  <Briefcase className="h-8 w-8 mx-auto mb-2 text-blue-400" />
                  <p className="font-medium text-white">Create Job</p>
                </CardContent>
              </Card>
              
              <Card 
                className={`cursor-pointer transition-all ${createType === 'course' ? 'bg-green-900 border-green-600' : 'bg-gray-900 border-gray-700 hover:border-green-600'}`}
                onClick={() => setCreateType('course')}
              >
                <CardContent className="p-4 text-center">
                  <BookOpen className="h-8 w-8 mx-auto mb-2 text-green-400" />
                  <p className="font-medium text-white">Create Course</p>
                </CardContent>
              </Card>
              
              <Card 
                className={`cursor-pointer transition-all ${createType === 'content' ? 'bg-purple-900 border-purple-600' : 'bg-gray-900 border-gray-700 hover:border-purple-600'}`}
                onClick={() => setCreateType('content')}
              >
                <CardContent className="p-4 text-center">
                  <FileText className="h-8 w-8 mx-auto mb-2 text-purple-400" />
                  <p className="font-medium text-white">Create Content</p>
                </CardContent>
              </Card>
              
              <Card 
                className={`cursor-pointer transition-all ${createType === 'event' ? 'bg-orange-900 border-orange-600' : 'bg-gray-900 border-gray-700 hover:border-orange-600'}`}
                onClick={() => setCreateType('event')}
              >
                <CardContent className="p-4 text-center">
                  <Calendar className="h-8 w-8 mx-auto mb-2 text-orange-400" />
                  <p className="font-medium text-white">Create Event</p>
                </CardContent>
              </Card>
            </div>

            {/* Dynamic Form Based on createType */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white capitalize">Create {createType}</CardTitle>
              </CardHeader>
              <CardContent>
                {createType === 'job' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-white">Job Title</Label>
                        <Input 
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.title || ''}
                          onChange={(e) => setFormData({...formData, title: e.target.value})}
                          placeholder="e.g. Senior Security Engineer"
                        />
                      </div>
                      <div>
                        <Label className="text-white">Company</Label>
                        <Input 
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.company || ''}
                          onChange={(e) => setFormData({...formData, company: e.target.value})}
                          placeholder="e.g. CyberCorp Inc."
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label className="text-white">Location</Label>
                        <Input 
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.location || ''}
                          onChange={(e) => setFormData({...formData, location: e.target.value})}
                          placeholder="e.g. New York, NY"
                        />
                      </div>
                      <div>
                        <Label className="text-white">Job Type</Label>
                        <Select value={formData.type || 'full-time'} onValueChange={(value) => setFormData({...formData, type: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="full-time">Full-time</SelectItem>
                            <SelectItem value="part-time">Part-time</SelectItem>
                            <SelectItem value="contract">Contract</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-white">Experience Level</Label>
                        <Select value={formData.level || 'mid'} onValueChange={(value) => setFormData({...formData, level: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="entry">Entry Level</SelectItem>
                            <SelectItem value="mid">Mid Level</SelectItem>
                            <SelectItem value="senior">Senior Level</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label className="text-white">Job Description</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.description || ''}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        placeholder="Describe the job role and responsibilities..."
                        rows={4}
                      />
                    </div>
                    <div>
                      <Label className="text-white">Requirements</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.requirements || ''}
                        onChange={(e) => setFormData({...formData, requirements: e.target.value})}
                        placeholder="List the job requirements and qualifications..."
                        rows={3}
                      />
                    </div>
                    <Button 
                      onClick={() => createJobMutation.mutate(formData)}
                      disabled={createJobMutation.isPending}
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      {createJobMutation.isPending ? "Creating..." : "Create Job"}
                    </Button>
                  </div>
                )}
                
                {createType === 'course' && (
                  <div className="space-y-4">
                    <div>
                      <Label className="text-white">Course Title</Label>
                      <Input 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.title || ''}
                        onChange={(e) => setFormData({...formData, title: e.target.value})}
                        placeholder="e.g. Advanced Penetration Testing"
                      />
                    </div>
                    <div>
                      <Label className="text-white">Description</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.description || ''}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        placeholder="Describe what students will learn..."
                        rows={4}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-white">Category</Label>
                        <Select value={formData.category || 'network-security'} onValueChange={(value) => setFormData({...formData, category: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="network-security">Network Security</SelectItem>
                            <SelectItem value="penetration-testing">Penetration Testing</SelectItem>
                            <SelectItem value="incident-response">Incident Response</SelectItem>
                            <SelectItem value="malware-analysis">Malware Analysis</SelectItem>
                            <SelectItem value="web-security">Web Security</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-white">Level</Label>
                        <Select value={formData.level || 'beginner'} onValueChange={(value) => setFormData({...formData, level: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="beginner">Beginner</SelectItem>
                            <SelectItem value="intermediate">Intermediate</SelectItem>
                            <SelectItem value="advanced">Advanced</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <Button 
                      onClick={() => createCourseMutation.mutate(formData)}
                      disabled={createCourseMutation.isPending}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      {createCourseMutation.isPending ? "Creating..." : "Create Course"}
                    </Button>
                  </div>
                )}
                
                {createType === 'content' && (
                  <div className="space-y-4">
                    <div>
                      <Label className="text-white">Content Title</Label>
                      <Input 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.title || ''}
                        onChange={(e) => setFormData({...formData, title: e.target.value})}
                        placeholder="e.g. Latest Cybersecurity Trends"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-white">Content Type</Label>
                        <Select value={formData.type || 'article'} onValueChange={(value) => setFormData({...formData, type: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="article">Article</SelectItem>
                            <SelectItem value="video">Video</SelectItem>
                            <SelectItem value="tutorial">Tutorial</SelectItem>
                            <SelectItem value="research">Research</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-white">Category</Label>
                        <Select value={formData.category || 'general'} onValueChange={(value) => setFormData({...formData, category: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="general">General</SelectItem>
                            <SelectItem value="news">News</SelectItem>
                            <SelectItem value="tutorial">Tutorial</SelectItem>
                            <SelectItem value="analysis">Analysis</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label className="text-white">Description</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.description || ''}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        placeholder="Brief description of the content..."
                        rows={3}
                      />
                    </div>
                    <div>
                      <Label className="text-white">Content</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.content || ''}
                        onChange={(e) => setFormData({...formData, content: e.target.value})}
                        placeholder="Write your content here..."
                        rows={6}
                      />
                    </div>
                    <Button 
                      onClick={() => createContentMutation.mutate(formData)}
                      disabled={createContentMutation.isPending}
                      className="bg-purple-600 hover:bg-purple-700 text-white"
                    >
                      {createContentMutation.isPending ? "Creating..." : "Create Content"}
                    </Button>
                  </div>
                )}
                
                {createType === 'event' && (
                  <div className="space-y-4">
                    <div>
                      <Label className="text-white">Event Title</Label>
                      <Input 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.title || ''}
                        onChange={(e) => setFormData({...formData, title: e.target.value})}
                        placeholder="e.g. Cybersecurity Hackathon 2024"
                      />
                    </div>
                    <div>
                      <Label className="text-white">Description</Label>
                      <Textarea 
                        className="bg-gray-800 border-gray-600 text-white"
                        value={formData.description || ''}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        placeholder="Describe the event..."
                        rows={4}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-white">Event Type</Label>
                        <Select value={formData.type || 'hackathon'} onValueChange={(value) => setFormData({...formData, type: value})}>
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="hackathon">Hackathon</SelectItem>
                            <SelectItem value="conference">Conference</SelectItem>
                            <SelectItem value="workshop">Workshop</SelectItem>
                            <SelectItem value="webinar">Webinar</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-white">Location</Label>
                        <Input 
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.location || ''}
                          onChange={(e) => setFormData({...formData, location: e.target.value})}
                          placeholder="e.g. San Francisco, CA"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-white">Start Date</Label>
                        <Input 
                          type="datetime-local"
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.startDate || ''}
                          onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label className="text-white">End Date</Label>
                        <Input 
                          type="datetime-local"
                          className="bg-gray-800 border-gray-600 text-white"
                          value={formData.endDate || ''}
                          onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                        />
                      </div>
                    </div>
                    <Button 
                      onClick={() => createEventMutation.mutate(formData)}
                      disabled={createEventMutation.isPending}
                      className="bg-orange-600 hover:bg-orange-700 text-white"
                    >
                      {createEventMutation.isPending ? "Creating..." : "Create Event"}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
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
                  <Card className="bg-gradient-to-r from-blue-900 to-blue-800 border-blue-700">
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

                  <Card className="bg-gradient-to-r from-purple-900 to-purple-800 border-purple-700">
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

                  <Card className="bg-gradient-to-r from-green-900 to-green-800 border-green-700">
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

                  <Card className="bg-gradient-to-r from-orange-900 to-orange-800 border-orange-700">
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

                  <Card className="bg-gradient-to-r from-gray-900 to-gray-800 border-gray-700">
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
                      {recentRegistrations.map((user: any) => (
                        <div key={user.id} className="flex items-center justify-between p-3 bg-gray-800 rounded-lg">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                              <span className="text-white text-sm font-semibold">
                                {user.username ? user.username.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase()}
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
    </div>
  );
}