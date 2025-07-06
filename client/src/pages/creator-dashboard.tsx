import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Briefcase, Calendar, FileText, LogOut, Plus, User } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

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

  const handleLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (response.ok) {
        window.location.href = '/';
      }
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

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
    <div className="min-h-screen cyber-dark cyber-text">
      {/* Header */}
      <header className="cyber-secondary border-b cyber-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold cyber-green">Creator Dashboard</h1>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <User className="w-5 h-5 cyber-green" />
                <span className="cyber-muted">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="px-2 py-1 text-xs bg-green-400 text-black rounded-full">
                  Creator
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="border-red-400 text-red-400 hover:bg-red-400 hover:text-black"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Jobs Posted</CardTitle>
              <Briefcase className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold cyber-text">{jobs.length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Courses Created</CardTitle>
              <BookOpen className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold cyber-text">{courses.length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Events Organized</CardTitle>
              <Calendar className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold cyber-text">{events.length}</div>
            </CardContent>
          </Card>

          <Card className="cyber-secondary cyber-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium cyber-muted">Content Published</CardTitle>
              <FileText className="h-4 w-4 cyber-green" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold cyber-text">{content.length}</div>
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