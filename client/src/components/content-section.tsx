import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Eye, Heart, Play, ArrowRight } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import type { Content } from "@shared/schema";

export default function ContentSection() {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();

  const { data: content = [], isLoading } = useQuery<Content[]>({
    queryKey: ["/api/content", filter !== "all" ? { type: filter } : {}],
    enabled: true,
  });

  const likeMutation = useMutation({
    mutationFn: (contentId: number) => apiRequest("POST", `/api/content/${contentId}/like`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/content"] });
    },
  });

  const displayedContent = showAll ? content : content.slice(0, 3);

  const filterButtons = [
    { key: "all", label: "All Content" },
    { key: "research-paper", label: "Research Papers" },
    { key: "article", label: "Articles" },
    { key: "promotion", label: "Promotions" },
  ];

  const handleLike = (contentId: number) => {
    likeMutation.mutate(contentId);
  };

  if (isLoading) {
    return (
      <section id="content" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">
              Expert <span className="matrix-glow">Content</span> & Insights
            </h2>
            <p className="text-xl cyber-muted max-w-2xl mx-auto">
              Writeups, blogs, and videos from leading cybersecurity professionals
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="cyber-secondary cyber-border rounded-xl p-6 animate-pulse">
                <div className="h-6 bg-gray-700 rounded mb-4"></div>
                <div className="h-4 bg-gray-700 rounded mb-2"></div>
                <div className="h-4 bg-gray-700 rounded w-2/3"></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="content" className="py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-4">
            Expert <span className="matrix-glow">Content</span> & Research
          </h2>
          <p className="text-xl cyber-muted max-w-2xl mx-auto">
            Research papers, articles, and promotional content from cybersecurity professionals
          </p>
        </div>

        {/* Content Categories */}
        <div className="flex flex-wrap justify-center gap-4 mb-12">
          {filterButtons.map((button) => (
            <Button
              key={button.key}
              onClick={() => setFilter(button.key)}
              className={
                filter === button.key
                  ? "cyber-green-bg text-black px-6 py-2 rounded-full font-semibold"
                  : "border cyber-border cyber-muted px-6 py-2 rounded-full hover:border-green-400 hover:text-green-400 transition-all duration-200"
              }
              variant={filter === button.key ? "default" : "outline"}
            >
              {button.label}
            </Button>
          ))}
        </div>

        {/* Content Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {displayedContent.length === 0 ? (
            <div className="col-span-full text-center py-12">
              <p className="text-xl cyber-muted">No content found for the selected filter.</p>
            </div>
          ) : (
            displayedContent.map((item) => (
              <Card key={item.id} className="cyber-secondary cyber-border hover:border-green-400 transition-all duration-200 hover:shadow-lg hover:shadow-green-400/10">
                <CardContent className="p-6">
                  <div className="flex items-center mb-4">
                    <Avatar className="w-10 h-10 mr-3">
                      <AvatarFallback className="cyber-green-bg text-black">
                        {item.authorId?.charAt(0) || "A"}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <h4 className="font-semibold">Author</h4>
                      <p className="cyber-muted text-sm">{item.category}</p>
                    </div>
                  </div>
                  <h3 className="text-xl font-semibold mb-3">{item.title}</h3>
                  <p className="cyber-muted mb-4">{item.description}</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4 text-sm cyber-muted">
                      <span>
                        <Eye className="w-4 h-4 inline mr-1" />
                        {item.views || 0} views
                      </span>
                      <span>
                        <Heart className="w-4 h-4 inline mr-1" />
                        {item.likes || 0} likes
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        onClick={() => handleLike(item.id)}
                        variant="ghost"
                        size="sm"
                        className="text-green-400 hover:text-green-400/80"
                      >
                        <Heart className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-green-400 hover:text-green-400/80"
                        onClick={() => {
                          if (item.type === "promotion" && item.promotionUrl) {
                            window.open(item.promotionUrl, '_blank');
                          }
                        }}
                      >
                        {item.type === "promotion" ? (
                          <>
                            Visit Link <ArrowRight className="w-4 h-4 ml-1" />
                          </>
                        ) : (
                          <>
                            Read More <ArrowRight className="w-4 h-4 ml-1" />
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="text-center mt-12">
          <Button 
            onClick={() => setShowAll(!showAll)}
            variant="outline"
            className="border-green-400 text-green-400 px-8 py-3 rounded-lg font-semibold hover:bg-green-400 hover:text-black transition-all duration-200"
          >
            {showAll ? "Show Less" : "Upload Your Content"}
          </Button>
        </div>
      </div>
    </section>
  );
}
