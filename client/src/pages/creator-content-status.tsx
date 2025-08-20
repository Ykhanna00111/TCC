import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, Clock, CheckCircle, XCircle, Eye, Edit, ArrowLeft } from 'lucide-react';
import { Link, useLocation } from 'wouter';

export default function CreatorContentStatus() {
  const [, setLocation] = useLocation();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  // Fetch creator's content with status
  const { data: creatorContent, isLoading } = useQuery({
    queryKey: ['/api/creator/my-content', { status: statusFilter !== 'all' ? statusFilter : undefined, type: typeFilter !== 'all' ? typeFilter : undefined }],
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-400" />;
      case 'approved':
        return <CheckCircle className="h-4 w-4 text-green-400" />;
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-400" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    const colors = {
      pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50',
      approved: 'bg-green-500/20 text-green-400 border-green-500/50',
      rejected: 'bg-red-500/20 text-red-400 border-red-500/50',
    };
    return colors[status as keyof typeof colors] || 'bg-gray-500/20 text-gray-400 border-gray-500/50';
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

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const groupedContent = Array.isArray(creatorContent) ? creatorContent.reduce((acc: any, item: any) => {
    if (!acc[item.status]) {
      acc[item.status] = [];
    }
    acc[item.status].push(item);
    return acc;
  }, {}) : {};

  return (
    <div className="min-h-screen bg-black text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            onClick={() => setLocation('/dashboard')}
            className="text-gray-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-3xl font-bold">
              <span className="text-white">Content</span>{' '}
              <span className="text-green-400">Status</span>
            </h1>
            <p className="text-gray-400">Track the moderation status of your submissions</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-4 mb-6">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48 bg-gray-800 border-gray-700">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent className="bg-gray-800 border-gray-700">
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-48 bg-gray-800 border-gray-700">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent className="bg-gray-800 border-gray-700">
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="job">Jobs</SelectItem>
              <SelectItem value="course">Courses</SelectItem>
              <SelectItem value="content">Content</SelectItem>
              <SelectItem value="event">Events</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Content Tabs */}
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4 bg-gray-800 border-gray-700">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="pending" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Pending ({groupedContent.pending?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="approved" className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Approved ({groupedContent.approved?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="rejected" className="flex items-center gap-2">
              <XCircle className="h-4 w-4" />
              Rejected ({groupedContent.rejected?.length || 0})
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <Clock className="h-5 w-5 text-yellow-400" />
                    Pending Review
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-yellow-400">
                    {groupedContent.pending?.length || 0}
                  </div>
                  <p className="text-gray-400 text-sm">Awaiting moderation</p>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <CheckCircle className="h-5 w-5 text-green-400" />
                    Approved
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-green-400">
                    {groupedContent.approved?.length || 0}
                  </div>
                  <p className="text-gray-400 text-sm">Live on platform</p>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <XCircle className="h-5 w-5 text-red-400" />
                    Rejected
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-red-400">
                    {groupedContent.rejected?.length || 0}
                  </div>
                  <p className="text-gray-400 text-sm">Needs revision</p>
                </CardContent>
              </Card>
            </div>

            {isLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
                <p className="text-gray-400 mt-2">Loading your content...</p>
              </div>
            ) : creatorContent && Array.isArray(creatorContent) && creatorContent.length > 0 ? (
              <div className="grid gap-4">
                {creatorContent.map((item: any) => (
                  <Card key={`${item.contentType}-${item.id}`} className="bg-gray-900 border-gray-700">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Badge className={`${getContentTypeColor(item.contentType)} text-white`}>
                            {item.contentType.toUpperCase()}
                          </Badge>
                          <Badge variant="outline" className={getStatusColor(item.status)}>
                            {getStatusIcon(item.status)}
                            <span className="ml-1">{item.status.toUpperCase()}</span>
                          </Badge>
                        </div>
                        <div className="text-sm text-gray-400">
                          {formatDate(item.createdAt)}
                        </div>
                      </div>

                      <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                      <p className="text-gray-300 text-sm line-clamp-2 mb-4">{item.description}</p>

                      {item.status === 'rejected' && item.rejectionReason && (
                        <div className="p-3 bg-red-900/20 border border-red-800 rounded mb-4">
                          <p className="text-red-300 text-sm">
                            <strong>Rejection Reason:</strong> {item.rejectionReason}
                          </p>
                        </div>
                      )}

                      {item.status === 'approved' && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-gray-600 text-gray-300 hover:bg-gray-800"
                          >
                            <Eye className="h-4 w-4 mr-2" />
                            View Live
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-gray-600 text-gray-300 hover:bg-gray-800"
                          >
                            <Edit className="h-4 w-4 mr-2" />
                            Edit
                          </Button>
                        </div>
                      )}

                      {item.status === 'rejected' && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 text-white"
                          >
                            <Edit className="h-4 w-4 mr-2" />
                            Revise & Resubmit
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">No Content Yet</h3>
                  <p className="text-gray-400 mb-4">You haven't submitted any content for review.</p>
                  <Link href="/dashboard">
                    <Button className="bg-green-600 hover:bg-green-700 text-white">
                      Create Your First Content
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Individual Status Tabs */}
          {['pending', 'approved', 'rejected'].map((status) => (
            <TabsContent key={status} value={status} className="space-y-4">
              {groupedContent[status] && groupedContent[status].length > 0 ? (
                <div className="grid gap-4">
                  {groupedContent[status].map((item: any) => (
                    <Card key={`${item.contentType}-${item.id}`} className="bg-gray-900 border-gray-700">
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <Badge className={`${getContentTypeColor(item.contentType)} text-white`}>
                              {item.contentType.toUpperCase()}
                            </Badge>
                            <Badge variant="outline" className={getStatusColor(item.status)}>
                              {getStatusIcon(item.status)}
                              <span className="ml-1">{item.status.toUpperCase()}</span>
                            </Badge>
                          </div>
                          <div className="text-sm text-gray-400">
                            {formatDate(item.createdAt)}
                          </div>
                        </div>

                        <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                        <p className="text-gray-300 text-sm line-clamp-2 mb-4">{item.description}</p>

                        {item.status === 'rejected' && item.rejectionReason && (
                          <div className="p-3 bg-red-900/20 border border-red-800 rounded mb-4">
                            <p className="text-red-300 text-sm">
                              <strong>Rejection Reason:</strong> {item.rejectionReason}
                            </p>
                          </div>
                        )}

                        {item.status === 'approved' && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-gray-600 text-gray-300 hover:bg-gray-800"
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              View Live
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-gray-600 text-gray-300 hover:bg-gray-800"
                            >
                              <Edit className="h-4 w-4 mr-2" />
                              Edit
                            </Button>
                          </div>
                        )}

                        {item.status === 'rejected' && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              className="bg-green-600 hover:bg-green-700 text-white"
                            >
                              <Edit className="h-4 w-4 mr-2" />
                              Revise & Resubmit
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="text-center py-8">
                    {getStatusIcon(status)}
                    <h3 className="text-lg font-semibold text-white mt-4 mb-2">
                      No {status} Content
                    </h3>
                    <p className="text-gray-400">
                      {status === 'pending' && 'No content is currently awaiting review.'}
                      {status === 'approved' && 'No content has been approved yet.'}
                      {status === 'rejected' && 'No content has been rejected.'}
                    </p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  );
}