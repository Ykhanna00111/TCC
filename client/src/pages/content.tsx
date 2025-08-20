import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { 
  Search, 
  Filter, 
  FileText, 
  Video, 
  Eye, 
  Heart, 
  Calendar,
  User as UserIcon,
  Play
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import BackButton from "@/components/back-button";

export default function ContentPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const { data: content = [], isLoading } = useQuery({
    queryKey: ['/api/content'],
  });

  // Filter content based on search and filters
  const filteredContent = (content as any[]).filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || item.type === typeFilter;
    const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    
    return matchesSearch && matchesType && matchesCategory && item.isPublished;
  });

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'research-paper': return <FileText className="w-4 h-4" />;
      case 'article': return <FileText className="w-4 h-4" />;
      case 'writeup': return <FileText className="w-4 h-4" />;
      case 'walkthrough': return <Play className="w-4 h-4" />;
      case 'video': return <Video className="w-4 h-4" />;
      case 'lab': return <Calendar className="w-4 h-4" />;
      case 'promotion': return <Heart className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'research-paper': return 'text-blue-400 border-blue-400';
      case 'article': return 'text-purple-400 border-purple-400';
      case 'writeup': return 'text-orange-400 border-orange-400';
      case 'walkthrough': return 'text-cyan-400 border-cyan-400';
      case 'video': return 'text-red-400 border-red-400';
      case 'lab': return 'text-yellow-400 border-yellow-400';
      case 'promotion': return 'text-pink-400 border-pink-400';
      default: return 'text-green-400 border-green-400';
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading content...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="mb-8">
          <BackButton className="mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">
            <span className="text-white">Cyber</span>
            <span className="text-green-400">InfoSec</span> Content
          </h1>
          <p className="text-gray-400">Discover research papers, articles, writeups, walkthroughs, videos, labs, and promotional content from cybersecurity experts</p>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search content..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-gray-800 border-gray-700 text-white pl-10"
            />
          </div>
          
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Content Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="research-paper">Research Papers</SelectItem>
              <SelectItem value="article">Articles</SelectItem>
              <SelectItem value="writeup">Writeups</SelectItem>
              <SelectItem value="walkthrough">Walkthroughs</SelectItem>
              <SelectItem value="video">Videos</SelectItem>
              <SelectItem value="lab">Labs</SelectItem>
              <SelectItem value="promotion">Promotions</SelectItem>
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="Web Security">Web Security</SelectItem>
              <SelectItem value="Network Security">Network Security</SelectItem>
              <SelectItem value="Malware Analysis">Malware Analysis</SelectItem>
              <SelectItem value="Penetration Testing">Penetration Testing</SelectItem>
              <SelectItem value="Incident Response">Incident Response</SelectItem>
              <SelectItem value="Cryptography">Cryptography</SelectItem>
              <SelectItem value="Education">Education</SelectItem>
              <SelectItem value="CTF">CTF</SelectItem>
            </SelectContent>
          </Select>

          <Button 
            variant="outline" 
            onClick={() => {
              setSearchTerm("");
              setTypeFilter("all");
              setCategoryFilter("all");
            }}
            className="border-gray-700 text-gray-300 hover:bg-gray-800"
          >
            <Filter className="w-4 h-4 mr-2" />
            Clear Filters
          </Button>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredContent.map((item: any) => (
            <Card key={item.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className={`text-xs ${getTypeColor(item.type)}`}>
                        <span className="flex items-center gap-1">
                          {getTypeIcon(item.type)}
                          {item.type}
                        </span>
                      </Badge>
                      <Badge variant="outline" className="text-xs text-blue-400 border-blue-400">
                        {item.category}
                      </Badge>
                    </div>
                    <CardTitle className="text-white text-lg line-clamp-2">{item.title}</CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {item.imageUrl && (
                  <div className="w-full h-40 bg-gray-700 rounded-lg overflow-hidden">
                    <img 
                      src={item.imageUrl} 
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                
                <p className="text-gray-300 text-sm line-clamp-3">
                  {item.description}
                </p>

                <div className="flex items-center justify-between text-sm text-gray-400">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center">
                      <Eye className="w-4 h-4 mr-1" />
                      <span>{item.views || 0}</span>
                    </div>
                    <div className="flex items-center">
                      <Heart className="w-4 h-4 mr-1" />
                      <span>{item.likes || 0}</span>
                    </div>
                  </div>
                  <div className="flex items-center text-xs">
                    <Calendar className="w-3 h-3 mr-1" />
                    {new Date(item.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center text-xs text-gray-500">
                    <UserIcon className="w-3 h-3 mr-1" />
                    <span>Author: {item.authorId}</span>
                  </div>
                  <Button 
                    size="sm" 
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => alert(`Read: ${item.title}\n\nType: ${item.type}\nCategory: ${item.category}\nViews: ${item.views}\nLikes: ${item.likes}\n\nDescription: ${item.description}\n\nContent: ${item.content}`)}
                  >
                    Read More
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredContent.length === 0 && (
          <div className="text-center py-12">
            <FileText className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No content found</h3>
            <p className="text-gray-500 mb-6">
              {searchTerm || typeFilter !== "all" || categoryFilter !== "all" 
                ? "Try adjusting your search or filters" 
                : "No published content available yet"}
            </p>
          </div>
        )}
      </main>
      
      <Footer />
    </div>
  );
}