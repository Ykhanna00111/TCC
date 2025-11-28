import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Eye } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import type { News } from "@shared/schema";

export default function NewsSection() {
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();

  const { data: news = [], isLoading } = useQuery<News[]>({
    queryKey: ["/api/news"],
    enabled: true,
  });

  const incrementViewsMutation = useMutation({
    mutationFn: (newsId: number) => apiRequest("GET", `/api/news/${newsId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/news"] });
    },
  });

  const featuredNews = news.find(item => item.isBreaking) || news[0];
  const sidebarNews = news.filter(item => item.id !== featuredNews?.id).slice(0, 4);

  const getCategoryColor = (category: string) => {
    switch (category) {
      case "breaking":
        return "bg-red-500 text-white";
      case "tech":
        return "bg-green-400 text-black";
      case "policy":
        return "bg-blue-500 text-white";
      case "research":
        return "bg-purple-500 text-white";
      case "alert":
        return "bg-orange-500 text-white";
      default:
        return "bg-green-400 text-black";
    }
  };

  const formatTimeAgo = (dateInput: Date | string | null) => {
    if (!dateInput) return "Unknown";
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return "Just now";
    if (diffInHours < 24) return `${diffInHours} hours ago`;
    const diffInDays = Math.floor(diffInHours / 24);
    return `${diffInDays} days ago`;
  };

  const handleReadMore = (newsId: number) => {
    incrementViewsMutation.mutate(newsId);
  };

  if (isLoading) {
    return (
      <section id="news" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">
              Latest <span className="matrix-glow">Cybersecurity</span> News
            </h2>
            <p className="text-xl cyber-muted max-w-2xl mx-auto">
              Stay updated with the latest threats, breaches, and security developments worldwide
            </p>
          </div>
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="cyber-secondary cyber-border rounded-xl overflow-hidden animate-pulse">
                <div className="h-64 bg-gray-700"></div>
                <div className="p-6">
                  <div className="h-6 bg-gray-700 rounded mb-4"></div>
                  <div className="h-4 bg-gray-700 rounded mb-2"></div>
                  <div className="h-4 bg-gray-700 rounded w-2/3"></div>
                </div>
              </div>
            </div>
            <div className="space-y-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="cyber-secondary cyber-border rounded-xl p-6 animate-pulse">
                  <div className="h-4 bg-gray-700 rounded mb-2"></div>
                  <div className="h-4 bg-gray-700 rounded w-2/3"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="news" className="py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-4">
            Latest <span className="matrix-glow">Cybersecurity</span> News
          </h2>
          <p className="text-xl cyber-muted max-w-2xl mx-auto">
            Stay updated with the latest threats, breaches, and security developments worldwide
          </p>
        </div>

        {/* News Grid */}
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Featured News */}
          {featuredNews && (
            <div className="lg:col-span-2">
              <Card className="cyber-secondary cyber-border overflow-hidden hover:border-green-400 transition-all duration-200 hover:shadow-lg hover:shadow-green-400/10">
                {featuredNews.imageUrl ? (
                  <img src={featuredNews.imageUrl} alt={featuredNews.title} className="w-full h-64 object-cover" />
                ) : (
                  <div className="w-full h-64 bg-gradient-to-br from-red-500/20 to-orange-600/20 flex items-center justify-center">
                    <div className="text-4xl cyber-green">🚨</div>
                  </div>
                )}
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <Badge className={getCategoryColor(featuredNews.category)}>
                      {featuredNews.category.toUpperCase()}
                    </Badge>
                    <span className="cyber-muted text-sm">{formatTimeAgo(featuredNews.createdAt)}</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-3">{featuredNews.title}</h3>
                  <p className="cyber-muted mb-4 leading-relaxed">{featuredNews.description}</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <span className="cyber-muted text-sm">
                        {featuredNews.author && `By ${featuredNews.author}`}
                      </span>
                      {featuredNews.views && (
                        <span className="cyber-muted text-sm ml-4">
                          <Eye className="w-4 h-4 inline mr-1" />
                          {featuredNews.views} views
                        </span>
                      )}
                    </div>
                    <Button
                      onClick={() => handleReadMore(featuredNews.id)}
                      variant="ghost"
                      className="text-green-400 hover:text-green-400/80 font-semibold"
                    >
                      Read Full Story <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* News Sidebar */}
          <div className="space-y-6">
            {sidebarNews.length === 0 ? (
              <Card className="cyber-secondary cyber-border">
                <CardContent className="p-6 text-center">
                  <p className="cyber-muted">No additional news available.</p>
                </CardContent>
              </Card>
            ) : (
              sidebarNews.map((item) => (
                <Card key={item.id} className="cyber-secondary cyber-border hover:border-green-400 transition-all duration-200">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge className={getCategoryColor(item.category)}>
                        {item.category.toUpperCase()}
                      </Badge>
                      <span className="cyber-muted text-sm">{formatTimeAgo(item.createdAt)}</span>
                    </div>
                    <h4 
                      className="font-semibold mb-2 hover:text-green-400 transition-colors cursor-pointer"
                      onClick={() => handleReadMore(item.id)}
                    >
                      {item.title}
                    </h4>
                    <p className="cyber-muted text-sm">{item.description}</p>
                    {item.views && (
                      <div className="mt-2 cyber-muted text-sm">
                        <Eye className="w-4 h-4 inline mr-1" />
                        {item.views} views
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>

        <div className="text-center mt-12">
          <Button 
            variant="outline"
            className="border-green-400 text-green-400 px-8 py-3 rounded-lg font-semibold hover:bg-green-400 hover:text-black transition-all duration-200"
          >
            Read All News
          </Button>
        </div>
      </div>
    </section>
  );
}
