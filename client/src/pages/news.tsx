import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Newspaper, Calendar, ExternalLink, TrendingUp } from "lucide-react";
import Header from "@/components/Header";
import BackButton from "@/components/back-button";
import { useState } from "react";

export default function NewsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const { data: news = [], isLoading } = useQuery({
    queryKey: ['/api/news'],
  });

  const filteredNews = (news as any[]).filter(article => {
    const matchesSearch = article.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         article.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSeverity = severityFilter === "all" || article.severity === severityFilter;
    const matchesType = typeFilter === "all" || article.category === typeFilter;
    
    return matchesSearch && matchesSeverity && matchesType;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading news...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <BackButton className="mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">Cybersecurity News</h1>
          <p className="text-gray-400">Stay updated with the latest security threats and developments</p>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Input
            placeholder="Search news..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-gray-800 border-gray-700 text-white"
          />
          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Severity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Severities</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="breaking">Breaking News</SelectItem>
              <SelectItem value="policy">Policy Update</SelectItem>
              <SelectItem value="vulnerability">Vulnerability</SelectItem>
              <SelectItem value="breach">Data Breach</SelectItem>
              <SelectItem value="malware">Malware</SelectItem>
              <SelectItem value="industry">Industry News</SelectItem>
            </SelectContent>
          </Select>
          <Button 
            variant="outline" 
            onClick={() => {
              setSearchTerm("");
              setSeverityFilter("all");
              setTypeFilter("all");
            }}
            className="border-gray-700 text-gray-300 hover:bg-gray-800"
          >
            Clear Filters
          </Button>
        </div>

        {/* News Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNews.map((article: any) => (
            <Card key={article.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-white text-lg line-clamp-2">{article.title}</CardTitle>
                    <CardDescription className="text-gray-400 mt-1 flex items-center">
                      <Calendar className="w-4 h-4 mr-1" />
                      {new Date(article.createdAt).toLocaleDateString()}
                    </CardDescription>
                  </div>
                  <TrendingUp className="w-6 h-6 text-red-400" />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-300 text-sm line-clamp-4">
                  {article.description}
                </p>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-purple-400 border-purple-400">
                    {article.category}
                  </Badge>
                  {article.isBreaking && (
                    <Badge className="bg-red-500 text-white">
                      Breaking
                    </Badge>
                  )}
                  {article.cveId && (
                    <Badge variant="outline" className="text-blue-400 border-blue-400">
                      {article.cveId}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center justify-between text-sm text-gray-400">
                  <span>By: {article.author}</span>
                  <div className="flex items-center text-blue-400">
                    <TrendingUp className="w-4 h-4 mr-1" />
                    <span>{article.views} views</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button 
                    className="flex-1 bg-red-600 hover:bg-red-700" 
                    size="sm"
                    onClick={() => alert(`News Article: ${article.title}\n\nCategory: ${article.category}\nAuthor: ${article.author}\nPublished: ${new Date(article.createdAt).toLocaleDateString()}\nViews: ${article.views}\n\nDescription: ${article.description}\n\nFull Content: ${article.content}`)}
                  >
                    <Newspaper className="w-4 h-4 mr-2" />
                    Read More
                  </Button>
                  {article.sourceUrl && (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="border-gray-600 text-gray-400"
                      onClick={() => window.open(article.sourceUrl, '_blank')}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredNews.length === 0 && (
          <div className="text-center py-12">
            <Newspaper className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No news found</h3>
            <p className="text-gray-500">Try adjusting your search criteria</p>
          </div>
        )}
      </main>
    </div>
  );
}