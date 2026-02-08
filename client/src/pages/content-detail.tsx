import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Calendar, User, Eye, ThumbsUp } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";

export default function ContentDetail() {
  const { id } = useParams<{ id: string }>();
  
  const { data: content, isLoading } = useQuery({
    queryKey: ['/api/content', id],
    enabled: !!id,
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

  if (!content) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4">Content Not Found</h1>
            <p className="text-gray-400 mb-6">The content you're looking for doesn't exist.</p>
            <Button asChild>
              <Link href="/content">Back to Content</Link>
            </Button>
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
        <Button variant="ghost" className="text-gray-400 hover:text-white mb-6" asChild>
          <Link href="/content">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Content
          </Link>
        </Button>
        
        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-3">
                  <Badge className="bg-green-100 text-green-800">
                    {(content as any).category || 'Tutorial'}
                  </Badge>
                  <Badge variant="secondary" className="text-xs">
                    {(content as any).type || 'Article'}
                  </Badge>
                </div>
                <CardTitle className="text-white text-2xl mb-3">
                  {(content as any).title}
                </CardTitle>
                <div className="flex items-center gap-4 text-sm text-gray-400 mb-4">
                  <div className="flex items-center gap-1">
                    <User className="h-4 w-4" />
                    <span>{(content as any).instructor || 'Anonymous'}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    <span>{new Date((content as any).createdAt || Date.now()).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Eye className="h-4 w-4" />
                    <span>{(content as any).views || 0} views</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ThumbsUp className="h-4 w-4" />
                    <span>{(content as any).likes || 0} likes</span>
                  </div>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="prose prose-invert max-w-none">
              {(content as any).imageUrl && (
                <div className="mb-6">
                  <img 
                    src={(content as any).imageUrl} 
                    alt={(content as any).title} 
                    className="rounded-lg w-full max-h-96 object-cover border border-gray-700" 
                  />
                </div>
              )}

              <p className="text-gray-300 text-lg mb-6">
                {(content as any).description || 'No description available.'}
              </p>
              
              {(content as any).content && (
                <div className="mt-6 p-4 bg-gray-900 rounded-lg border border-gray-700">
                  <h3 className="text-white font-semibold mb-3">Content</h3>
                  <div className="text-gray-300 whitespace-pre-wrap">
                    {(content as any).content}
                  </div>
                </div>
              )}
              
              {(content as any).requirements && (content as any).requirements.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-white font-semibold mb-3">Requirements</h3>
                  <ul className="list-disc list-inside text-gray-300 space-y-1">
                    {(content as any).requirements.map((req: string, index: number) => (
                      <li key={index}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}
              
              {(content as any).objectives && (content as any).objectives.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-white font-semibold mb-3">Learning Objectives</h3>
                  <ul className="list-disc list-inside text-gray-300 space-y-1">
                    {(content as any).objectives.map((obj: string, index: number) => (
                      <li key={index}>{obj}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            
            <div className="flex gap-3 mt-8 pt-6 border-t border-gray-700">
              <Button className="bg-green-600 hover:bg-green-700">
                <ThumbsUp className="w-4 h-4 mr-2" />
                Like Content
              </Button>
              <Button variant="outline" className="border-gray-600 text-gray-300">
                Share
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
      
      <Footer />
    </div>
  );
}