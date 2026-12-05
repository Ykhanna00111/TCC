import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Calendar, Eye, ThumbsUp, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";
import { getSafeExternalUrl } from "@/lib/safe-url";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import type { Content } from "@shared/schema";

type PublicContent = Omit<Content, "organizationId"> & { organizationName: string | null };

export default function ContentDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  
  const { data: content, isLoading, isError, refetch } = useQuery<PublicContent>({
    queryKey: ['/api/content', id],
    queryFn: async () => {
      const res = await fetch(`/api/content/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch content");
      return res.json();
    },
    enabled: !!id,
  });

  const likeMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/content/${id}/like`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/content', id] });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
            <p className="text-gray-400 mt-2">Loading content...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-gutter py-section flex-1">
          <Card className="bg-card border-border">
            <CardContent className="flex flex-col items-start gap-4 py-8">
              <p role="alert" className="text-muted-foreground">This contribution could not be loaded.</p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
                <Button variant="link" asChild><Link href="/content">Back to knowledge</Link></Button>
              </div>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  if (!content) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4" data-testid="text-content-not-found">Content Not Found</h1>
            <p className="text-gray-400 mb-6">The content you're looking for doesn't exist.</p>
            <Button asChild data-testid="link-back-content">
              <Link href="/content">Back to Content</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const c = content;
  const safeExternalLink = getSafeExternalUrl(c.externalLink);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Button variant="ghost" className="text-gray-400 mb-6" asChild data-testid="link-back-content">
          <Link href="/content">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Content
          </Link>
        </Button>
        
        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-3 flex-wrap">
                  <Badge className="bg-green-100 text-green-800">
                    {c.category || 'Tutorial'}
                  </Badge>
                  <Badge variant="secondary" className="text-xs">
                    {c.type || 'Article'}
                  </Badge>
                </div>
                <CardTitle className="text-white text-2xl mb-3" data-testid="text-content-title">
                  {c.title}
                </CardTitle>
                <div className="flex items-center gap-4 text-sm text-gray-400 mb-4 flex-wrap">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    <span>{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "Publication date unavailable"}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Eye className="h-4 w-4" />
                    <span data-testid="text-content-views">{c.views || 0} views</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ThumbsUp className="h-4 w-4" />
                    <span data-testid="text-content-likes">{c.likes || 0} likes</span>
                  </div>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="prose prose-invert max-w-none">
              {c.imageUrl && (
                <div className="mb-6">
                  <img 
                    src={c.imageUrl} 
                    alt={c.title} 
                    className="rounded-md w-full max-h-96 object-cover border border-gray-700"
                    data-testid="img-content"
                  />
                </div>
              )}

              <p className="text-gray-300 text-lg mb-6" data-testid="text-content-description">
                {c.description || 'No description available.'}
              </p>
              
              {c.content && (
                <div className="mt-6 p-4 bg-gray-900 rounded-md border border-gray-700">
                  <h3 className="text-white font-semibold mb-3">Content</h3>
                  <div className="text-gray-300 whitespace-pre-wrap">
                    {c.content}
                  </div>
                </div>
              )}
              
            </div>
            
            <div className="flex gap-3 mt-8 pt-6 border-t border-gray-700 flex-wrap">
              {user ? (
                <Button
                  className="bg-green-600"
                  onClick={() => likeMutation.mutate()}
                  disabled={likeMutation.isPending}
                  data-testid="button-like-content"
                >
                  <ThumbsUp className="w-4 h-4 mr-2" />
                  {likeMutation.isPending ? "Liking..." : "Like content"}
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link href="/login">Sign in to like content</Link>
                </Button>
              )}
              {likeMutation.isError ? (
                <p role="alert" className="self-center text-sm text-destructive">
                  Your like could not be recorded. Please try again.
                </p>
              ) : null}
              {safeExternalLink && (
                <Button variant="outline" className="border-gray-600 text-gray-300" asChild data-testid="button-view-external">
                  <a href={safeExternalLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    View External Link
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
      
      <Footer />
    </div>
  );
}
