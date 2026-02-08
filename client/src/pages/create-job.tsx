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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertJobSchema } from "@shared/schema";
import { useLocation } from "wouter";
import { ArrowLeft, Briefcase, ExternalLink } from "lucide-react";
import { Link } from "wouter";
import Header from "@/components/Header";

export default function CreateJob() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Parse URL parameters to get pre-selected values
  const urlParams = new URLSearchParams(window.location.search);
  const workTypeParam = urlParams.get('workType') || 'onsite';

  const form = useForm({
    resolver: zodResolver(insertJobSchema),
    defaultValues: {
      title: "",
      company: "",
      location: workTypeParam === "remote" ? "Remote" : "",
      salary: "",
      type: "full-time",
      workType: workTypeParam,
      level: "mid",
      description: "",
      requirements: "",
      companyLogo: "",
      externalLink: "",
      isActive: true,
    },
  });

  const createJobMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/jobs", data),
    onSuccess: () => {
      toast({
        title: "Success!",
        description: "Job posting created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      setLocation("/dashboard");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create job posting",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    createJobMutation.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />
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
              <Briefcase className="cyber-green mr-3" />
              Post New Job
            </h1>
            <p className="cyber-muted">Create a cybersecurity job posting for the community</p>
          </div>
        </div>

        <Card className="cyber-secondary cyber-border">
          <CardHeader>
            <CardTitle className="cyber-text">Job Details</CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Job Title</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Senior Security Engineer"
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
                    name="company"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Company</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Company name"
                            className="cyber-dark cyber-border cyber-text"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Location</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Remote, New York, etc."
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
                    name="workType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Work Type</FormLabel>
                        <Select onValueChange={(value) => {
                          field.onChange(value);
                          if (value === "remote") {
                            form.setValue("location", "Remote");
                          }
                        }} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select work type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="remote">Remote</SelectItem>
                            <SelectItem value="onsite">Onsite</SelectItem>
                            <SelectItem value="hybrid">Hybrid</SelectItem>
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
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="cyber-text">Job Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select job type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="full-time">Full-time</SelectItem>
                            <SelectItem value="part-time">Part-time</SelectItem>
                            <SelectItem value="contract">Contract</SelectItem>
                            <SelectItem value="internship">Internship</SelectItem>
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
                        <FormLabel className="cyber-text">Experience Level</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="cyber-dark cyber-border cyber-text">
                              <SelectValue placeholder="Select level" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="cyber-dark cyber-border">
                            <SelectItem value="entry">Entry Level</SelectItem>
                            <SelectItem value="mid">Mid Level</SelectItem>
                            <SelectItem value="senior">Senior Level</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="salary"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Salary/Compensation *</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. $80,000 - $120,000 or 'Unpaid'"
                          className="cyber-dark cyber-border cyber-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-4">
                  <FormLabel className="cyber-text">Company Logo</FormLabel>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <FormLabel className="cyber-text text-sm">Upload Logo</FormLabel>
                      <Input
                        type="file"
                        accept="image/*"
                        className="cyber-dark cyber-border cyber-text"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            // Convert to URL for preview/display
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              form.setValue("companyLogo", event.target?.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="companyLogo"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="cyber-text text-sm">Or paste URL</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="https://example.com/logo.png"
                              className="cyber-dark cyber-border cyber-text"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  {form.watch("companyLogo") && (
                    <div className="mt-2">
                      <img 
                        src={form.watch("companyLogo")} 
                        alt="Company Logo Preview" 
                        className="max-w-24 max-h-24 object-contain border border-gray-600 rounded"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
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
                          placeholder="https://company.com/careers/apply"
                          className="cyber-dark cyber-border cyber-text"
                          data-testid="input-external-link"
                          {...field}
                        />
                      </FormControl>
                      <p className="text-xs text-gray-500">Add a link where applicants can apply directly</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Job Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Describe the role, responsibilities, and what makes this position exciting..."
                          className="cyber-dark cyber-border cyber-text min-h-[120px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="requirements"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="cyber-text">Requirements & Qualifications</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="List the required skills, experience, certifications, and qualifications..."
                          className="cyber-dark cyber-border cyber-text min-h-[120px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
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
                    disabled={createJobMutation.isPending}
                    className="cyber-green-bg text-black px-8"
                  >
                    {createJobMutation.isPending ? "Creating..." : "Post Job"}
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