import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { 
  FileText, 
  Video, 
  Edit, 
  Trash2, 
  Eye, 
  Heart, 
  Search, 
  Plus, 
  ArrowLeft,
  MoreVertical,
  Calendar,
  Briefcase,
  GraduationCap
} from "lucide-react";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import Header from "@/components/Header";
import { Link } from "wouter";

export default function MyContentPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedContent, setSelectedContent] = useState<any>(null);

  const { data: content = [], isLoading: contentLoading } = useQuery({
    queryKey: ['/api/content'],
  });
  
  const { data: jobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ['/api/jobs'],
  });
  
  const { data: courses = [], isLoading: coursesLoading } = useQuery({
    queryKey: ['/api/courses'],
  });
  
  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['/api/events'],
  });

  const isLoading = contentLoading || jobsLoading || coursesLoading || eventsLoading;

  // Combine all creator content into one array
  const allCreatorContent = [
    ...(content as any[]).map(item => ({ ...item, contentType: 'content' })),
    ...(jobs as any[]).map(item => ({ ...item, contentType: 'job' })),
    ...(courses as any[]).map(item => ({ ...item, contentType: 'course' })),
    ...(events as any[]).map(item => ({ ...item, contentType: 'event' }))
  ];

  // Filter user's content only based on actual user ownership
  const userContent = allCreatorContent.filter(item => {
    if (!user) return false;
    
    // Check ownership based on content type
    const isOwner = (item.contentType === 'job' && item.posterId === user.id) ||
                   (item.contentType === 'course' && item.instructorId === user.id) ||
                   (item.contentType === 'event' && item.organizerId === user.id) ||
                   (item.contentType === 'content' && item.authorId === user.id);
    
    if (!isOwner) return false;
    
    const title = item.title || item.name || '';
    const description = item.description || '';
    const matchesSearch = title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || item.contentType === typeFilter || item.type === typeFilter;
    const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    
    return matchesSearch && matchesType && matchesCategory;
  });

  const deleteContentMutation = useMutation({
    mutationFn: async ({ id, contentType }: { id: number, contentType: string }) => {
      const endpoint = contentType === 'job' ? 'jobs' : 
                      contentType === 'course' ? 'courses' :
                      contentType === 'event' ? 'events' : 'content';
      return await apiRequest(`/api/${endpoint}/${id}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (_, variables) => {
      const contentTypeName = variables.contentType === 'job' ? 'Job' :
                             variables.contentType === 'course' ? 'Course' :
                             variables.contentType === 'event' ? 'Event' : 'Content';
      toast({
        title: "Success!",
        description: `${contentTypeName} deleted successfully.`,
      });
      
      // Invalidate all relevant queries
      queryClient.invalidateQueries({ queryKey: ['/api/content'] });
      queryClient.invalidateQueries({ queryKey: ['/api/jobs'] });
      queryClient.invalidateQueries({ queryKey: ['/api/courses'] });
      queryClient.invalidateQueries({ queryKey: ['/api/events'] });
      
      setDeleteDialogOpen(false);
      setSelectedContent(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete item",
        variant: "destructive",
      });
    },
  });

  const handleDelete = (content: any) => {
    setSelectedContent(content);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (selectedContent) {
      deleteContentMutation.mutate({ 
        id: selectedContent.id, 
        contentType: selectedContent.contentType 
      });
    }
  };

  const getTypeIcon = (contentType: string, type?: string) => {
    if (contentType === 'job') return <Briefcase className="w-4 h-4" />;
    if (contentType === 'course') return <GraduationCap className="w-4 h-4" />;
    if (contentType === 'event') return <Calendar className="w-4 h-4" />;
    
    switch (type) {
      case 'video': return <Video className="w-4 h-4" />;
      case 'writeup': return <FileText className="w-4 h-4" />;
      case 'walkthrough': return <FileText className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getTypeColor = (contentType: string, type?: string) => {
    if (contentType === 'job') return 'text-green-400 border-green-400';
    if (contentType === 'course') return 'text-blue-400 border-blue-400';
    if (contentType === 'event') return 'text-orange-400 border-orange-400';
    
    switch (type) {
      case 'video': return 'text-red-400 border-red-400';
      case 'writeup': return 'text-purple-400 border-purple-400';
      case 'walkthrough': return 'text-blue-400 border-blue-400';
      default: return 'text-green-400 border-green-400';
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading your content...</div>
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
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
          
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">My Content</h1>
              <p className="text-gray-400">Manage your published content and drafts</p>
            </div>
            <Button className="bg-green-600 hover:bg-green-700" asChild>
              <Link href="/create-content">
                <Plus className="w-4 h-4 mr-2" />
                Create New
              </Link>
            </Button>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search your content..."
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
              <SelectItem value="job">Jobs</SelectItem>
              <SelectItem value="course">Courses</SelectItem>
              <SelectItem value="event">Events</SelectItem>
              <SelectItem value="content">Articles</SelectItem>
              <SelectItem value="writeup">Writeups</SelectItem>
              <SelectItem value="walkthrough">Walkthroughs</SelectItem>
              <SelectItem value="video">Videos</SelectItem>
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
            Clear Filters
          </Button>
        </div>

        {/* Content Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-400">{userContent.length}</div>
                <div className="text-sm text-gray-400">Total Content</div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-400">
                  {userContent.reduce((sum, item) => sum + (item.views || 0), 0)}
                </div>
                <div className="text-sm text-gray-400">Total Views</div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-red-400">
                  {userContent.reduce((sum, item) => sum + (item.likes || 0), 0)}
                </div>
                <div className="text-sm text-gray-400">Total Likes</div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-400">
                  {userContent.filter(item => item.isPublished || item.isActive).length}
                </div>
                <div className="text-sm text-gray-400">Published</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {userContent.map((item: any) => (
            <Card key={item.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className={`text-xs ${getTypeColor(item.contentType, item.type)}`}>
                        <span className="flex items-center gap-1">
                          {getTypeIcon(item.contentType, item.type)}
                          {item.contentType === 'content' ? (item.type || 'Article') : 
                           item.contentType === 'job' ? 'Job' :
                           item.contentType === 'course' ? 'Course' : 
                           item.contentType === 'event' ? 'Event' : item.contentType}
                        </span>
                      </Badge>
                      {item.category && (
                        <Badge variant="outline" className="text-xs text-blue-400 border-blue-400">
                          {item.category}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-white text-lg line-clamp-2">{item.title || item.name}</CardTitle>
                    <CardDescription className="text-gray-400 mt-1">
                      <div className="flex items-center text-xs">
                        <Calendar className="w-3 h-3 mr-1" />
                        {new Date(item.createdAt).toLocaleDateString()}
                      </div>
                    </CardDescription>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => alert(`Edit functionality for: ${item.title}`)}>
                        <Edit className="mr-2 h-4 w-4" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => alert(`View analytics for: ${item.title}`)}>
                        <Eye className="mr-2 h-4 w-4" />
                        View Analytics
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onClick={() => handleDelete(item)}
                        className="text-red-400"
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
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
                  <Badge 
                    variant="outline" 
                    className={`text-xs ${(item.isPublished || item.isActive) ? 'text-green-400 border-green-400' : 'text-yellow-400 border-yellow-400'}`}
                  >
                    {(item.isPublished || item.isActive) ? 'Published' : 'Draft'}
                  </Badge>
                </div>

                <div className="flex gap-2">
                  <Button 
                    size="sm" 
                    variant="outline" 
                    className="flex-1 border-gray-600 text-gray-300"
                    onClick={() => alert(`Edit: ${item.title}`)}
                  >
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </Button>
                  <Button 
                    size="sm" 
                    className="flex-1 bg-green-600 hover:bg-green-700"
                    onClick={() => alert(`View: ${item.title}\n\nType: ${item.type}\nCategory: ${item.category}\nViews: ${item.views}\nLikes: ${item.likes}\n\nDescription: ${item.description}\n\nContent: ${item.content}`)}
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    View
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {userContent.length === 0 && (
          <div className="text-center py-12">
            <FileText className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No content found</h3>
            <p className="text-gray-500 mb-6">
              {searchTerm || typeFilter !== "all" || categoryFilter !== "all" 
                ? "Try adjusting your filters" 
                : "Start sharing your knowledge with the community"}
            </p>
            {!searchTerm && typeFilter === "all" && categoryFilter === "all" && (
              <Button className="bg-green-600 hover:bg-green-700" asChild>
                <Link href="/create-content">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Content
                </Link>
              </Button>
            )}
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent className="bg-gray-800 border-gray-700">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-white">Delete Content</AlertDialogTitle>
              <AlertDialogDescription className="text-gray-400">
                Are you sure you want to delete "{selectedContent?.title}"? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel 
                onClick={() => setDeleteDialogOpen(false)}
                className="bg-gray-700 border-gray-600 text-gray-300"
              >
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction 
                onClick={confirmDelete}
                className="bg-red-600 hover:bg-red-700"
                disabled={deleteContentMutation.isPending}
              >
                {deleteContentMutation.isPending ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}