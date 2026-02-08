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
import { insertCourseSchema } from "@shared/schema";
import { useLocation } from "wouter";
import { ArrowLeft, BookOpen, ExternalLink } from "lucide-react";
import { Link } from "wouter";

export default function CreateCourse() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Parse URL parameters to get pre-selected values
  const urlParams = new URLSearchParams(window.location.search);
  const categoryParam = urlParams.get('category');
  
  // Convert category name to matching value format
  const getCategoryValue = (category: string) => {
    const categoryMap: {[key: string]: string} = {
      "Network Security": "network-security",
      "Penetration Testing": "penetration-testing",
      "Incident Response": "incident-response",
      "Malware Analysis": "malware-analysis",
      "Web Security": "web-security",
      "Cryptography": "cryptography",
      "Digital Forensics": "digital-forensics",
      "Cloud Security": "cloud-security",
      "Mobile Security": "mobile-security",
      "IoT Security": "iot-security",
      "DevSecOps": "devsecops",
      "Risk Management": "risk-management"
    };
    return categoryMap[category] || "network-security";
  };

  const form = useForm({
    resolver: zodResolver(insertCourseSchema),
    defaultValues: {
      title: "",
      description: "",
      price: "",
      isFree: true,
      duration: 1,
      level: "beginner",
      category: categoryParam ? getCategoryValue(categoryParam) : "network-security",
      imageUrl: "",
      externalLink: "",
      isPublished: false,
    },
  });

  const isFree = form.watch("isFree");

  const createCourseMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/courses", data),
    onSuccess: () => {
      toast({
        title: "Success!",
        description: "Course created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/courses"] });
      setLocation("/dashboard");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create course",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    const courseData = {
      ...data,
      price: data.isFree ? "0" : data.price,
    };
    createCourseMutation.mutate(courseData);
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
              <BookOpen className="cyber-green mr-3" />
              Create New Course
            </h1>
            <p className="cyber-muted">Share your cybersecurity knowledge with the platform</p>
          </div>
        </div>

        <Card className="cyber-secondary cyber-border">
          <CardHeader>
            <CardTitle className="cyber-text">Course Details</CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Course Title</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. Advanced Penetration Testing Techniques"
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
                      <FormLabel className="cyber-text">Course Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Describe what students will learn, prerequisites, and outcomes..."
                          className="cyber-dark cyber-border cyber-text min-h-[120px]"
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
                            <SelectItem value="network-security">Network Security</SelectItem>
                            <SelectItem value="penetration-testing">Penetration Testing</SelectItem>
                            <SelectItem value="incident-response">Incident Response</SelectItem>
                            <SelectItem value="malware-analysis">Malware Analysis</SelectItem>
                            <SelectItem value="web-security">Web Security</SelectItem>
                            <SelectItem value="cryptography">Cryptography</SelectItem>
                            <SelectItem value="digital-forensics">Digital Forensics</SelectItem>
                            <SelectItem value="cloud-security">Cloud Security</SelectItem>
                            <SelectItem value="mobile-security">Mobile Security</SelectItem>
                            <SelectItem value="iot-security">IoT Security</SelectItem>
                            <SelectItem value="devsecops">DevSecOps</SelectItem>
                            <SelectItem value="risk-management">Risk Management</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="level"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Difficulty Level</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select level" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="beginner">Beginner</SelectItem>
                            <SelectItem value="intermediate">Intermediate</SelectItem>
                            <SelectItem value="advanced">Advanced</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="duration"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Duration (hours)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min="1"
                            placeholder="e.g. 10"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                            onChange={(e) => field.onChange(parseInt(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="space-y-4">
                    <FormLabel className="cyber-text">Course Image</FormLabel>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <FormLabel className="cyber-text text-sm">Upload Image</FormLabel>
                        <Input
                          type="file"
                          accept="image/*"
                          className="cyber-dark cyber-border cyber-text"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (event) => {
                                form.setValue("imageUrl", event.target?.result as string);
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </div>
                      <FormField
                        control={form.control}
                        name="imageUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="cyber-text text-sm">Or paste URL</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="https://example.com/course-image.jpg"
                                className="cyber-dark cyber-border cyber-text"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    {form.watch("imageUrl") && (
                      <div className="mt-2">
                        <img 
                          src={form.watch("imageUrl")} 
                          alt="Course Image Preview" 
                          className="max-w-48 max-h-32 object-cover border border-gray-600 rounded"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <FormField
                  control={form.control}
                  name="externalLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text flex items-center gap-2">
                        <ExternalLink className="w-4 h-4" />
                        External Link (Optional)
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://example.com/enroll"
                          className="cyber-dark cyber-border cyber-text"
                          data-testid="input-external-link"
                          {...field}
                        />
                      </FormControl>
                      <p className="text-xs text-gray-500">Add a link where students can enroll or access the course</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Pricing Section */}
                <div className="space-y-4">
                  <FormField
                    control={form.control}
                    name="isFree"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border cyber-border p-4">
                        <div className="space-y-0.5">
                          <FormLabel className="cyber-text text-base">Free Course</FormLabel>
                          <div className="cyber-muted text-sm">
                            Make this course available for free to all users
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

                  {!isFree && (
                    <FormField
                      control={form.control}
                      name="price"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="cyber-text">Course Price ($)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="e.g. 99.99"
                              className="cyber-dark cyber-border cyber-text"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                <FormField
                  control={form.control}
                  name="isPublished"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border cyber-border p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="cyber-text text-base">Publish Course</FormLabel>
                        <div className="cyber-muted text-sm">
                          Make this course visible to students immediately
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
                    disabled={createCourseMutation.isPending}
                    className="cyber-green-bg text-black px-8"
                  >
                    {createCourseMutation.isPending ? "Creating..." : "Create Course"}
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