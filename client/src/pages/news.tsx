import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, X, ArrowLeft, Calendar, User, Eye } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";
import { useState } from "react";

export default function NewsPage() {
  const [filter, setFilter] = useState('all');
  const queryClient = useQueryClient();

  // Fetch user announcements
  const { data: announcements = [], isLoading } = useQuery({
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

  const filteredAnnouncements = announcements.filter((announcement: any) => {
    if (filter === 'all') return true;
    return announcement.type === filter;
  });

  const getTypeColor = (type: string) => {
    const colors = {
      banner: 'bg-blue-100 text-blue-800 border-blue-200',
      popup: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      feed: 'bg-green-100 text-green-800 border-green-200',
      highlight: 'bg-purple-100 text-purple-800 border-purple-200',
    };
    return colors[type as keyof typeof colors] || 'bg-gray-100 text-gray-800 border-gray-200';
  };

  const handleAnnouncementClick = (announcementId: number) => {
    viewMutation.mutate(announcementId);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
            <p className="text-gray-400 mt-2">Loading announcements...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
          
          <div className="flex items-center gap-3 mb-6">
            <Bell className="h-8 w-8 text-green-400" />
            <div>
              <h1 className="text-3xl font-bold text-white">News & Announcements</h1>
              <p className="text-gray-400">Stay updated with the latest platform news and updates</p>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-2 mb-6">
            <Button 
              variant={filter === 'all' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('all')}
              className={filter === 'all' ? 'bg-green-600 text-white' : 'border-gray-600 text-gray-300'}
            >
              All
            </Button>
            <Button 
              variant={filter === 'banner' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('banner')}
              className={filter === 'banner' ? 'bg-blue-600 text-white' : 'border-gray-600 text-gray-300'}
            >
              Banners
            </Button>
            <Button 
              variant={filter === 'popup' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('popup')}
              className={filter === 'popup' ? 'bg-yellow-600 text-white' : 'border-gray-600 text-gray-300'}
            >
              Alerts
            </Button>
            <Button 
              variant={filter === 'feed' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('feed')}
              className={filter === 'feed' ? 'bg-green-600 text-white' : 'border-gray-600 text-gray-300'}
            >
              Feed
            </Button>
            <Button 
              variant={filter === 'highlight' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('highlight')}
              className={filter === 'highlight' ? 'bg-purple-600 text-white' : 'border-gray-600 text-gray-300'}
            >
              Highlights
            </Button>
          </div>
        </div>

        {/* Announcements List */}
        <div className="space-y-4">
          {filteredAnnouncements.length > 0 ? (
            filteredAnnouncements.map((announcement: any) => (
              <Card key={announcement.id} className="bg-gray-800 border-gray-700 hover:border-gray-600 transition-colors">
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <Badge className={getTypeColor(announcement.type)}>
                          {announcement.type}
                        </Badge>
                        <div className="flex items-center gap-2 text-sm text-gray-400">
                          <Calendar className="h-4 w-4" />
                          {new Date(announcement.createdAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric'
                          })}
                        </div>
                      </div>
                      <CardTitle className="text-white text-xl mb-2">{announcement.title}</CardTitle>
                      <CardDescription className="text-gray-300">
                        {announcement.content}
                      </CardDescription>
                    </div>
                    {announcement.isDismissible && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-gray-400 hover:text-white"
                        onClick={() => dismissMutation.mutate(announcement.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4 text-sm text-gray-400">
                      <div className="flex items-center gap-1">
                        <User className="h-4 w-4" />
                        <span>Admin</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Eye className="h-4 w-4" />
                        <span>Priority: {announcement.displayOrder}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {announcement.ctaText && announcement.ctaUrl && (
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white"
                          onClick={() => {
                            handleAnnouncementClick(announcement.id);
                            window.open(announcement.ctaUrl, '_blank');
                          }}
                        >
                          {announcement.ctaText}
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-gray-600 text-gray-300 hover:bg-gray-700"
                        onClick={() => handleAnnouncementClick(announcement.id)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        Mark as Read
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : (
            <Card className="bg-gray-800 border-gray-700">
              <CardContent className="text-center py-12">
                <Bell className="h-12 w-12 text-gray-600 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-300 mb-2">No announcements found</h3>
                <p className="text-gray-400">
                  {filter === 'all' ? 
                    'There are no announcements available at the moment.' :
                    `No ${filter} announcements found. Try selecting a different filter.`
                  }
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
      
      <Footer />
    </div>
  );
}