import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { FileText, Video, Image, Link as LinkIcon, Save, Eye, ArrowLeft } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Header from "@/components/Header";
import { Link } from "wouter";
import {
  hasOrganizationWorkspacePermission,
  type OrganizationWorkspaceSummary,
} from "@/lib/organization-workspace-navigation";

export default function CreateContentPage() {
  const [location] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Parse URL params
  const urlParams = new URLSearchParams(window.location.search);
  const contentType = urlParams.get('type') || 'article';
  const organizationId = urlParams.get("organizationId");
  const contentId = urlParams.get("contentId");
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    content: '',
    type: contentType,
    category: '',
    imageUrl: '',
    videoUrl: '',
    tags: '',
    externalLink: '',
  });

  const [preview, setPreview] = useState(false);

  const organizationContentQuery = useQuery({
    queryKey: ["/api/employer/organizations", organizationId, "content"],
    queryFn: async () => {
      const response = await fetch(
        `/api/employer/organizations/${encodeURIComponent(organizationId!)}/content`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unable to load organization content.");
      return response.json() as Promise<{ content: Array<Record<string, unknown>> }>;
    },
    enabled: Boolean(organizationId && contentId),
  });

  const organizationAccessQuery = useQuery({
    queryKey: ["/api/employer/organizations"],
    queryFn: async () => {
      const response = await fetch("/api/employer/organizations", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to verify organization access.");
      return response.json() as Promise<{ organizations: OrganizationWorkspaceSummary[] }>;
    },
    enabled: Boolean(organizationId),
  });

  useEffect(() => {
    if (!contentId || !organizationContentQuery.data) return;
    const item = organizationContentQuery.data.content.find((entry) => String(entry.id) === contentId);
    if (!item) return;
    setFormData((current) => ({
      ...current,
      title: String(item.title ?? ""),
      description: String(item.description ?? ""),
      content: String(item.content ?? ""),
      type: String(item.type ?? current.type),
      category: String(item.category ?? ""),
      imageUrl: String(item.imageUrl ?? ""),
      videoUrl: String(item.videoUrl ?? ""),
      externalLink: String(item.externalLink ?? ""),
    }));
  }, [contentId, organizationContentQuery.data]);

  const contentIsReady = !contentId || (
    Boolean(organizationId) &&
    !organizationContentQuery.isLoading &&
    !organizationContentQuery.isError &&
    Boolean(organizationContentQuery.data?.content.some((item) => String(item.id) === contentId))
  );

  const createContentMutation = useMutation({
    mutationFn: (data: any) => {
      if (!organizationId) return apiRequest("POST", "/api/content", data);
      const { tags: _tags, ...organizationContentData } = data;
      return apiRequest(
        contentId ? "PATCH" : "POST",
        `/api/employer/organizations/${encodeURIComponent(organizationId)}/content${contentId ? `/${contentId}` : ""}`,
        organizationContentData,
      );
    },
    onSuccess: () => {
      toast({
        title: contentId ? "Content updated" : "Success!",
        description: contentId
          ? "Your content was returned to platform moderation."
          : "Your content has been submitted for review.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/content'] });
      if (organizationId) {
        queryClient.invalidateQueries({
          queryKey: [`/api/employer/organizations/${encodeURIComponent(organizationId)}`, "content"],
        });
      }
      window.location.href = organizationId
        ? `/employer/organizations/${encodeURIComponent(organizationId)}/profile`
        : "/my-content";
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create content",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.description || !formData.content || !formData.category) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    if (formData.content.trim().length < 100) {
      toast({
        title: "Content is too short",
        description: "Write at least 100 characters before submitting.",
        variant: "destructive",
      });
      return;
    }
    createContentMutation.mutate(formData);
  };

  if (organizationId && organizationAccessQuery.isLoading) {
    return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Checking organization content access…</main>;
  }
  if (organizationId && organizationAccessQuery.isError) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12">
        <p role="alert">Unable to verify organization content access.</p>
        <Button variant="outline" onClick={() => void organizationAccessQuery.refetch()}>Try again</Button>
      </main>
    );
  }
  if (organizationId && !hasOrganizationWorkspacePermission(
      organizationAccessQuery.data?.organizations ?? [],
      organizationId,
      "canManageContent",
    )) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12">
        <p role="alert">You do not have permission to manage content for this organization.</p>
        <Button variant="outline" asChild><Link href="/employer/dashboard">Employer dashboard</Link></Button>
      </main>
    );
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'video': return <Video className="w-5 h-5" />;
      case 'writeup': return <FileText className="w-5 h-5" />;
      case 'walkthrough': return <FileText className="w-5 h-5" />;
      default: return <FileText className="w-5 h-5" />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'video': return 'text-red-400';
      case 'writeup': return 'text-purple-400';
      case 'walkthrough': return 'text-blue-400';
      default: return 'text-green-400';
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />
      
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
          
          <div className="flex items-center gap-3 mb-2">
            <div className={getTypeColor(formData.type)}>
              {getTypeIcon(formData.type)}
            </div>
            <h1 className="text-3xl font-bold text-white">
              {contentId ? "Edit" : "Create"} {formData.type.charAt(0).toUpperCase() + formData.type.slice(1)}
            </h1>
          </div>
          <p className="text-gray-400">Share your knowledge with the cybersecurity community</p>
          {organizationId && (
            <p className="mt-2 text-sm text-gray-400">
              This contribution keeps you as its individual author and remains unpublished until it
              passes platform moderation and you publish it. Editing returns it to moderation.
            </p>
          )}
        </div>

        {contentId && organizationContentQuery.isLoading && <p role="status">Loading content…</p>}
        {contentId && organizationContentQuery.isError && <p role="alert">This organization content could not be loaded.</p>}
        {contentId && !organizationId && <p role="alert">Organization content must be edited from its organization workspace.</p>}
        {contentId && !organizationContentQuery.isLoading && organizationContentQuery.data &&
          !organizationContentQuery.data.content.some((item) => String(item.id) === contentId) && (
            <p role="alert">This content is unavailable or not authored by you for this organization.</p>
          )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2">
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white">Content Details</CardTitle>
                <CardDescription className="text-gray-400">
                  Fill in the details for your {formData.type}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {contentIsReady && <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="title" className="text-white">Title *</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Enter a compelling title..."
                      className="bg-gray-700 border-gray-600 text-white"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="type" className="text-white">Content Type</Label>
                      <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                        <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="research-paper">Research Paper</SelectItem>
                          <SelectItem value="article">Article</SelectItem>
                          <SelectItem value="writeup">Writeup</SelectItem>
                          <SelectItem value="walkthrough">Walkthrough</SelectItem>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="lab">Lab</SelectItem>
                          <SelectItem value="promotion">Promotion</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="category" className="text-white">Category *</Label>
                      <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
                        <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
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
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description" className="text-white">Description *</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Provide a brief description of your content..."
                      className="bg-gray-700 border-gray-600 text-white min-h-[80px]"
                      required
                    />
                  </div>

                  {formData.type === 'video' && (
                    <div className="space-y-4">
                      <Label className="text-white">Video</Label>
                      <div className="grid grid-cols-1 gap-4">
                        {!organizationId && (
                          <div>
                            <Label className="text-white text-sm">Upload Video</Label>
                            <Input
                              type="file"
                              accept="video/*"
                              className="bg-gray-700 border-gray-600 text-white"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onload = (event) => {
                                    setFormData({ ...formData, videoUrl: event.target?.result as string });
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </div>
                        )}
                        <div>
                          <Label htmlFor="videoUrl" className="text-white text-sm">Or paste Video URL</Label>
                          <Input
                            id="videoUrl"
                            value={formData.videoUrl}
                            onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })}
                            placeholder="https://youtube.com/watch?v=..."
                            className="bg-gray-700 border-gray-600 text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-4">
                    <Label className="text-white">Cover Image</Label>
                    <div className="grid grid-cols-1 gap-4">
                      {!organizationId && (
                        <div>
                          <Label className="text-white text-sm">Upload Image</Label>
                          <Input
                            type="file"
                            accept="image/*"
                            className="bg-gray-700 border-gray-600 text-white"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = (event) => {
                                  setFormData({ ...formData, imageUrl: event.target?.result as string });
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </div>
                      )}
                      <div>
                        <Label htmlFor="imageUrl" className="text-white text-sm">Or paste Image URL</Label>
                        <Input
                          id="imageUrl"
                          value={formData.imageUrl}
                          onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                          placeholder="https://example.com/image.jpg"
                          className="bg-gray-700 border-gray-600 text-white"
                        />
                      </div>
                    </div>
                    {formData.imageUrl && (
                      <div className="mt-2">
                        <img 
                          src={formData.imageUrl} 
                          alt="Cover Image Preview" 
                          className="max-w-48 max-h-32 object-cover border border-gray-600 rounded"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="externalLink" className="text-white flex items-center gap-2">
                      <LinkIcon className="w-4 h-4" />
                      External Link (Optional)
                    </Label>
                    <Input
                      id="externalLink"
                      value={formData.externalLink}
                      onChange={(e) => setFormData({ ...formData, externalLink: e.target.value })}
                      placeholder="https://example.com/full-article"
                      className="bg-gray-700 border-gray-600 text-white"
                      data-testid="input-external-link"
                    />
                    <p className="text-xs text-gray-500">Add a link where readers can view the full content or resource</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="content" className="text-white">Content *</Label>
                    <Textarea
                      id="content"
                      value={formData.content}
                      onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                      placeholder="Write your content here... You can use markdown formatting."
                      className="bg-gray-700 border-gray-600 text-white min-h-[300px]"
                      required
                    />
                    <p className="text-xs text-gray-500">
                      Tip: You can use markdown syntax for formatting (headings, links, code blocks, etc.)
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <Button
                      type="submit"
                      className="bg-green-600 hover:bg-green-700"
                      disabled={createContentMutation.isPending}
                    >
                      <Save className="w-4 h-4 mr-2" />
                      {createContentMutation.isPending
                        ? (contentId ? "Saving…" : "Submitting…")
                        : (contentId ? "Save Changes" : "Submit for Moderation")}
                    </Button>
                    
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPreview(!preview)}
                      className="border-gray-600 text-gray-300"
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      {preview ? 'Hide Preview' : 'Preview'}
                    </Button>
                  </div>
                </form>}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Content Guidelines */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Content Guidelines</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm text-gray-400 space-y-2">
                  <p>• Use clear, descriptive titles</p>
                  <p>• Provide accurate technical information</p>
                  <p>• Include proper attribution for sources</p>
                  <p>• Use appropriate categories and tags</p>
                  <p>• Follow community guidelines</p>
                </div>
              </CardContent>
            </Card>

            {/* Markdown Help */}
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-sm">Markdown Formatting</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-xs text-gray-400 space-y-1">
                  <p><code className="bg-gray-700 px-1 rounded"># Heading</code></p>
                  <p><code className="bg-gray-700 px-1 rounded">**Bold**</code></p>
                  <p><code className="bg-gray-700 px-1 rounded">*Italic*</code></p>
                  <p><code className="bg-gray-700 px-1 rounded">`Code`</code></p>
                  <p><code className="bg-gray-700 px-1 rounded">[Link](url)</code></p>
                  <p><code className="bg-gray-700 px-1 rounded">```code block```</code></p>
                </div>
              </CardContent>
            </Card>

            {/* Preview */}
            {preview && formData.title && (
              <Card className="bg-gray-800 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white text-sm">Preview</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <h3 className="font-semibold text-white text-sm">{formData.title}</h3>
                    <p className="text-xs text-gray-400">{formData.description}</p>
                    <div className="flex gap-2">
                      <Badge variant="outline" className="text-xs text-purple-400 border-purple-400">
                        {formData.type}
                      </Badge>
                      {formData.category && (
                        <Badge variant="outline" className="text-xs text-blue-400 border-blue-400">
                          {formData.category}
                        </Badge>
                      )}
                    </div>
                    {formData.content && (
                      <div className="text-xs text-gray-300 line-clamp-3">
                        {formData.content.slice(0, 100)}...
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}