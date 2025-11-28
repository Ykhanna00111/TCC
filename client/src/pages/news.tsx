import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Newspaper, ArrowLeft, Calendar, Eye, ExternalLink, User } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";
import { useState } from "react";
import type { News } from "@shared/schema";

export default function NewsPage() {
  const [filter, setFilter] = useState('all');

  const { data: news = [], isLoading } = useQuery<News[]>({
    queryKey: ['/api/news'],
  });

  const filteredNews = news.filter((item: News) => {
    if (filter === 'all') return true;
    return item.category === filter;
  });

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      breaking: 'bg-red-500 text-white',
      tech: 'bg-green-500 text-white',
      policy: 'bg-blue-500 text-white',
      research: 'bg-purple-500 text-white',
      alert: 'bg-orange-500 text-white',
    };
    return colors[category] || 'bg-gray-500 text-white';
  };

  const formatDate = (date: Date | string | null) => {
    if (!date) return 'Unknown date';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
            <p className="text-gray-400 mt-2">Loading news...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Link>
          </Button>
          
          <div className="flex items-center gap-3 mb-6">
            <Newspaper className="h-8 w-8 text-green-400" />
            <div>
              <h1 className="text-3xl font-bold text-white" data-testid="text-page-title">Cybersecurity News</h1>
              <p className="text-gray-400">Latest threats, breaches, and security developments</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            <Button 
              variant={filter === 'all' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('all')}
              className={filter === 'all' ? 'bg-green-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-all"
            >
              All
            </Button>
            <Button 
              variant={filter === 'breaking' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('breaking')}
              className={filter === 'breaking' ? 'bg-red-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-breaking"
            >
              Breaking
            </Button>
            <Button 
              variant={filter === 'tech' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('tech')}
              className={filter === 'tech' ? 'bg-green-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-tech"
            >
              Tech
            </Button>
            <Button 
              variant={filter === 'policy' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('policy')}
              className={filter === 'policy' ? 'bg-blue-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-policy"
            >
              Policy
            </Button>
            <Button 
              variant={filter === 'research' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('research')}
              className={filter === 'research' ? 'bg-purple-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-research"
            >
              Research
            </Button>
            <Button 
              variant={filter === 'alert' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter('alert')}
              className={filter === 'alert' ? 'bg-orange-600 text-white' : 'border-gray-600 text-gray-300'}
              data-testid="button-filter-alert"
            >
              Alerts
            </Button>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredNews.length > 0 ? (
            filteredNews.map((item: News) => (
              <Card 
                key={item.id} 
                className="bg-gray-800 border-gray-700 hover:border-green-500 transition-all duration-200 flex flex-col"
                data-testid={`card-news-${item.id}`}
              >
                {item.imageUrl && (
                  <div className="h-48 overflow-hidden rounded-t-lg">
                    <img 
                      src={item.imageUrl} 
                      alt={item.title} 
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                )}
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge className={getCategoryColor(item.category)}>
                      {item.category.toUpperCase()}
                    </Badge>
                    {item.isBreaking && (
                      <Badge className="bg-red-600 text-white animate-pulse">
                        BREAKING
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-white text-lg line-clamp-2" data-testid={`text-news-title-${item.id}`}>
                    {item.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <CardDescription className="text-gray-300 line-clamp-3 mb-4 flex-1">
                    {item.description}
                  </CardDescription>
                  
                  <div className="mt-auto space-y-3">
                    <div className="flex items-center gap-4 text-sm text-gray-400">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        <span>{formatDate(item.createdAt!)}</span>
                      </div>
                      {item.views !== null && item.views !== undefined && (
                        <div className="flex items-center gap-1">
                          <Eye className="h-4 w-4" />
                          <span>{item.views} views</span>
                        </div>
                      )}
                    </div>
                    
                    {item.author && (
                      <div className="flex items-center gap-1 text-sm text-gray-400">
                        <User className="h-4 w-4" />
                        <span>By {item.author}</span>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {item.sourceUrl && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 border-gray-600 text-gray-300 hover:bg-gray-700"
                          onClick={() => window.open(item.sourceUrl!, '_blank')}
                          data-testid={`button-source-${item.id}`}
                        >
                          <ExternalLink className="h-4 w-4 mr-1" />
                          Source
                        </Button>
                      )}
                      <Button
                        size="sm"
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                        data-testid={`button-read-more-${item.id}`}
                      >
                        Read More
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : (
            <div className="col-span-full">
              <Card className="bg-gray-800 border-gray-700">
                <CardContent className="text-center py-12">
                  <Newspaper className="h-12 w-12 text-gray-600 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-300 mb-2" data-testid="text-no-news">No news found</h3>
                  <p className="text-gray-400">
                    {filter === 'all' ? 
                      'There are no news items available at the moment.' :
                      `No ${filter} news found. Try selecting a different category.`
                    }
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
