import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Briefcase, Calendar, FileText, Plus } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import Header from "@/components/Header";
import BackButton from "@/components/back-button";

export default function CreatorDashboard() {
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();

  const { data: jobs = [] } = useQuery({
    queryKey: ['/api/jobs'],
    enabled: !isLoading,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['/api/courses'],
    enabled: !isLoading,
  });

  const { data: events = [] } = useQuery({
    queryKey: ['/api/events'], 
    enabled: !isLoading,
  });

  const { data: content = [] } = useQuery({
    queryKey: ['/api/content'],
    enabled: !isLoading,
  });



  if (isLoading) {
    return (
      <div className="min-h-screen cyber-dark cyber-text flex items-center justify-center">
        <div className="text-center">
          <div className="cyber-green text-4xl mb-4">⟨⟩</div>
          <div>Loading creator dashboard...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Header />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <BackButton className="mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Jobs Posted</CardTitle>
              <Briefcase className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{(jobs as any[]).length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Courses Created</CardTitle>
              <BookOpen className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{(courses as any[]).length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Events Organized</CardTitle>
              <Calendar className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{(events as any[]).length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Content Published</CardTitle>
              <FileText className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{(content as any[]).length}</div>
            </CardContent>
          </Card>
        </div>

        {/* Create Content Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card className="cyber-secondary cyber-border">
            <CardHeader>
              <CardTitle className="cyber-text">Create New Content</CardTitle>
              <CardDescription className="cyber-muted">
                Publish jobs, courses, events, and educational content
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                className="w-full justify-start cyber-green-bg text-black hover:bg-opacity-80"
                onClick={() => window.location.href = '/create-job'}
              >
                <Plus className="w-4 h-4 mr-2" />
                Post a Job
              </Button>
              <Button
                className="w-full justify-start cyber-green-bg text-black hover:bg-opacity-80"
                onClick={() => window.location.href = '/create-course'}
              >
                <Plus className="w-4 h-4 mr-2" />
                Create a Course
              </Button>
              <Button
                className="w-full justify-start cyber-green-bg text-black hover:bg-opacity-80"
                onClick={() => window.location.href = '/create-event'}
              >
                <Plus className="w-4 h-4 mr-2" />
                Organize an Event
              </Button>
              <Button
                className="w-full justify-start cyber-green-bg text-black hover:bg-opacity-80"
                onClick={() => window.location.href = '/create-content'}
              >
                <Plus className="w-4 h-4 mr-2" />
                Publish Content
              </Button>
              <Button
                className="w-full justify-start cyber-green-bg text-black hover:bg-opacity-80"
                onClick={() => window.location.href = '/create-news'}
              >
                <Plus className="w-4 h-4 mr-2" />
                Post Updates
              </Button>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader>
              <CardTitle className="cyber-text">Platform Overview</CardTitle>
              <CardDescription className="cyber-muted">
                Your contribution to the community
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center">
                <div className="text-2xl font-bold cyber-green mb-2">
                  {jobs.length + courses.length + events.length + content.length}
                </div>
                <div className="cyber-muted">Total Items Created</div>
              </div>
              <div className="pt-4">
                <Button
                  variant="outline"
                  className="w-full border-green-400 text-green-400 hover:bg-green-400 hover:text-black"
                  onClick={() => window.location.href = '/'}
                >
                  View Public Platform
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}