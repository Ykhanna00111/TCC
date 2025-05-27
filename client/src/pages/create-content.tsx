import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertContentSchema } from "@shared/schema";
import { useLocation } from "wouter";
import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "wouter";

export default function CreateContent() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(insertContentSchema),
    defaultValues: {
      title: "",
      description: "",
      type: "writeup",
      category: "penetration-testing",
      content: "",
      imageUrl: "",
      videoUrl: "",
      isPublished: false,
    },
  });

  const contentType = form.watch("type");

  const createContentMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/content", data),
    onSuccess: () => {
      toast({
        title: "Success!",
        description: "Content uploaded successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/content"] });
      setLocation("/dashboard");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to upload content",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    createContentMutation.mutate(data);
  };

  return (
    <div className="min-h-screen cyber-dark cyber-text">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex items-center mb-8">
          <Link href="/dashboard">
            <Button variant="ghost" className="cyber-green mr-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold flex items-center">
              <FileText className="cyber-green mr-3" />
              Upload Content
            </h1>
            <p className="cyber-muted">Share your knowledge through writeups, tutorials, videos, and tools</p>
          </div>
        </div>

        <Card className="cyber-secondary cyber-border">
          <CardHeader>
            <CardTitle className="cyber-text">Content Details</CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Content Title</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. SQL Injection Walkthrough - TryHackMe"
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Brief description of your content..."
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Content Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select content type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="writeup">Writeup</SelectItem>
                            <SelectItem value="tutorial">Tutorial</SelectItem>
                            <SelectItem value="video">Video</SelectItem>
                            <SelectItem value="tool">Tool</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="category"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Category</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="penetration-testing">Penetration Testing</SelectItem>
                            <SelectItem value="web-security">Web Security</SelectItem>
                            <SelectItem value="network-security">Network Security</SelectItem>
                            <SelectItem value="malware-analysis">Malware Analysis</SelectItem>
                            <SelectItem value="digital-forensics">Digital Forensics</SelectItem>
                            <SelectItem value="incident-response">Incident Response</SelectItem>
                            <SelectItem value="cryptography">Cryptography</SelectItem>
                            <SelectItem value="social-engineering">Social Engineering</SelectItem>
                            <SelectItem value="osint">OSINT</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {(contentType === "video" || contentType === "tutorial") && (
                  <FormField
                    control={form.control}
                    name="videoUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Video URL</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="imageUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Featured Image URL (Optional)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://example.com/image.jpg"
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="content"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Content Body</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Write your detailed content here. Use markdown for formatting..."
                          className="cyber-dark cyber-border cyber-text min-h-[300px]"
                          {...field}
                        />
                      </FormControl>
                      <div className="text-sm cyber-muted mt-2">
                        Tip: You can use markdown formatting for better presentation
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="isPublished"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border cyber-border p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="cyber-text text-base">Publish Content</FormLabel>
                        <div className="cyber-muted text-sm">
                          Make this content visible to the community immediately
                        </div>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <div className="flex justify-end space-x-4 pt-6">
                  <Link href="/dashboard">
                    <Button variant="outline" className="border-gray-600 text-gray-400">
                      Cancel
                    </Button>
                  </Link>
                  <Button
                    type="submit"
                    disabled={createContentMutation.isPending}
                    className="cyber-green-bg text-black px-8"
                  >
                    {createContentMutation.isPending ? "Uploading..." : "Upload Content"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}