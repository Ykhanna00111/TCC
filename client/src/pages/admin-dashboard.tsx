import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Shield, Check, X, Clock, BarChart3, History, AlertTriangle, Bell, LogOut } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Link, useLocation } from "wouter";
import { useAuth } from '@/hooks/useAuth';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('pending');
  const [selectedContent, setSelectedContent] = useState<any>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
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
          <TabsList className="grid w-full grid-cols-3 bg-gray-800 border-gray-700">
            <TabsTrigger value="pending" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Pending Review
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

          {/* Statistics Tab */}
          <TabsContent value="stats" className="space-y-4">
            {statsLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                <p className="text-gray-400 mt-2">Loading statistics...</p>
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
            ) : null}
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