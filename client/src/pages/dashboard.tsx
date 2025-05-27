import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";
import { 
  Briefcase, 
  BookOpen, 
  FileText, 
  Calendar, 
  Eye, 
  Heart, 
  Users,
  Plus,
  Edit,
  Trash2 
} from "lucide-react";
import type { Job, Course, Content, Event } from "@shared/schema";

export default function Dashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");

  const { data: myJobs = [] } = useQuery<Job[]>({
    queryKey: ["/api/jobs", { creator: user?.id }],
    enabled: !!user,
  });

  const { data: myCourses = [] } = useQuery<Course[]>({
    queryKey: ["/api/courses", { instructor: user?.id }],
    enabled: !!user,
  });

  const { data: myContent = [] } = useQuery<Content[]>({
    queryKey: ["/api/content", { author: user?.id }],
    enabled: !!user,
  });

  const { data: myEvents = [] } = useQuery<Event[]>({
    queryKey: ["/api/events", { creator: user?.id }],
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="min-h-screen cyber-dark cyber-text flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Please sign in to access your dashboard</h1>
          <Button
            onClick={() => window.location.href = "/api/login"}
            className="cyber-green-bg text-black"
          >
            Sign In
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen cyber-dark cyber-text">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">
            Welcome back, <span className="cyber-green">{user.firstName || user.email}</span>
          </h1>
          <p className="cyber-muted">Manage your content, courses, jobs, and events</p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="cyber-secondary cyber-border">
            <CardContent className="p-4 text-center">
              <Briefcase className="cyber-green w-8 h-8 mx-auto mb-2" />
              <div className="text-2xl font-bold">{myJobs.length}</div>
              <div className="cyber-muted text-sm">Job Posts</div>
            </CardContent>
          </Card>
          <Card className="cyber-secondary cyber-border">
            <CardContent className="p-4 text-center">
              <BookOpen className="cyber-green w-8 h-8 mx-auto mb-2" />
              <div className="text-2xl font-bold">{myCourses.length}</div>
              <div className="cyber-muted text-sm">Courses</div>
            </CardContent>
          </Card>
          <Card className="cyber-secondary cyber-border">
            <CardContent className="p-4 text-center">
              <FileText className="cyber-green w-8 h-8 mx-auto mb-2" />
              <div className="text-2xl font-bold">{myContent.length}</div>
              <div className="cyber-muted text-sm">Content</div>
            </CardContent>
          </Card>
          <Card className="cyber-secondary cyber-border">
            <CardContent className="p-4 text-center">
              <Calendar className="cyber-green w-8 h-8 mx-auto mb-2" />
              <div className="text-2xl font-bold">{myEvents.length}</div>
              <div className="cyber-muted text-sm">Events</div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-5 cyber-secondary">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="jobs">Jobs</TabsTrigger>
            <TabsTrigger value="courses">Courses</TabsTrigger>
            <TabsTrigger value="content">Content</TabsTrigger>
            <TabsTrigger value="events">Events</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Recent Activity */}
              <Card className="cyber-secondary cyber-border">
                <CardHeader>
                  <CardTitle className="cyber-text">Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {myContent.slice(0, 3).map((item) => (
                      <div key={item.id} className="flex items-center space-x-3">
                        <FileText className="cyber-green w-4 h-4" />
                        <div className="flex-1">
                          <p className="font-medium">{item.title}</p>
                          <div className="flex items-center space-x-4 text-sm cyber-muted">
                            <span><Eye className="w-3 h-3 inline mr-1" />{item.views}</span>
                            <span><Heart className="w-3 h-3 inline mr-1" />{item.likes}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Quick Actions */}
              <Card className="cyber-secondary cyber-border">
                <CardHeader>
                  <CardTitle className="cyber-text">Quick Actions</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <Link href="/create-job">
                      <Button className="w-full cyber-green-bg text-black">
                        <Plus className="w-4 h-4 mr-2" />
                        Post Job
                      </Button>
                    </Link>
                    <Link href="/create-course">
                      <Button className="w-full cyber-green-bg text-black">
                        <Plus className="w-4 h-4 mr-2" />
                        Create Course
                      </Button>
                    </Link>
                    <Link href="/create-content">
                      <Button className="w-full cyber-green-bg text-black">
                        <Plus className="w-4 h-4 mr-2" />
                        Upload Content
                      </Button>
                    </Link>
                    <Link href="/create-event">
                      <Button className="w-full cyber-green-bg text-black">
                        <Plus className="w-4 h-4 mr-2" />
                        Create Event
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="jobs" className="mt-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Your Job Posts</h2>
              <Link href="/create-job">
                <Button className="cyber-green-bg text-black">
                  <Plus className="w-4 h-4 mr-2" />
                  Post New Job
                </Button>
              </Link>
            </div>
            <div className="grid gap-4">
              {myJobs.length === 0 ? (
                <Card className="cyber-secondary cyber-border">
                  <CardContent className="p-8 text-center">
                    <Briefcase className="cyber-muted w-16 h-16 mx-auto mb-4" />
                    <p className="cyber-muted">No job posts yet. Create your first job posting!</p>
                  </CardContent>
                </Card>
              ) : (
                myJobs.map((job) => (
                  <Card key={job.id} className="cyber-secondary cyber-border">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-lg font-semibold">{job.title}</h3>
                          <p className="cyber-muted">{job.company}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <Badge className={job.isActive ? "cyber-green-bg text-black" : "bg-gray-500 text-white"}>
                              {job.isActive ? "Active" : "Inactive"}
                            </Badge>
                            <Badge variant="outline">{job.type}</Badge>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="ghost" className="cyber-green">
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="courses" className="mt-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Your Courses</h2>
              <Link href="/create-course">
                <Button className="cyber-green-bg text-black">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Course
                </Button>
              </Link>
            </div>
            <div className="grid gap-4">
              {myCourses.length === 0 ? (
                <Card className="cyber-secondary cyber-border">
                  <CardContent className="p-8 text-center">
                    <BookOpen className="cyber-muted w-16 h-16 mx-auto mb-4" />
                    <p className="cyber-muted">No courses yet. Create your first course!</p>
                  </CardContent>
                </Card>
              ) : (
                myCourses.map((course) => (
                  <Card key={course.id} className="cyber-secondary cyber-border">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-lg font-semibold">{course.title}</h3>
                          <p className="cyber-muted">{course.description}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <Badge className={course.isPublished ? "cyber-green-bg text-black" : "bg-gray-500 text-white"}>
                              {course.isPublished ? "Published" : "Draft"}
                            </Badge>
                            <Badge className={course.isFree ? "cyber-green-bg text-black" : "bg-red-500 text-white"}>
                              {course.isFree ? "Free" : `$${course.price}`}
                            </Badge>
                            <span className="cyber-muted text-sm">
                              <Users className="w-3 h-3 inline mr-1" />
                              {course.enrollmentCount} enrolled
                            </span>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="ghost" className="cyber-green">
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="content" className="mt-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Your Content</h2>
              <Link href="/create-content">
                <Button className="cyber-green-bg text-black">
                  <Plus className="w-4 h-4 mr-2" />
                  Upload Content
                </Button>
              </Link>
            </div>
            <div className="grid gap-4">
              {myContent.length === 0 ? (
                <Card className="cyber-secondary cyber-border">
                  <CardContent className="p-8 text-center">
                    <FileText className="cyber-muted w-16 h-16 mx-auto mb-4" />
                    <p className="cyber-muted">No content yet. Upload your first piece!</p>
                  </CardContent>
                </Card>
              ) : (
                myContent.map((item) => (
                  <Card key={item.id} className="cyber-secondary cyber-border">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-lg font-semibold">{item.title}</h3>
                          <p className="cyber-muted">{item.description}</p>
                          <div className="flex items-center gap-4 mt-2 text-sm cyber-muted">
                            <Badge variant="outline">{item.type}</Badge>
                            <span><Eye className="w-3 h-3 inline mr-1" />{item.views} views</span>
                            <span><Heart className="w-3 h-3 inline mr-1" />{item.likes} likes</span>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="ghost" className="cyber-green">
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="events" className="mt-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Your Events</h2>
              <Link href="/create-event">
                <Button className="cyber-green-bg text-black">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Event
                </Button>
              </Link>
            </div>
            <div className="grid gap-4">
              {myEvents.length === 0 ? (
                <Card className="cyber-secondary cyber-border">
                  <CardContent className="p-8 text-center">
                    <Calendar className="cyber-muted w-16 h-16 mx-auto mb-4" />
                    <p className="cyber-muted">No events yet. Create your first event!</p>
                  </CardContent>
                </Card>
              ) : (
                myEvents.map((event) => (
                  <Card key={event.id} className="cyber-secondary cyber-border">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-lg font-semibold">{event.title}</h3>
                          <p className="cyber-muted">{event.description}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <Badge variant="outline">{event.type}</Badge>
                            {event.prizePool && (
                              <Badge className="cyber-green-bg text-black">{event.prizePool}</Badge>
                            )}
                            <span className="cyber-muted text-sm">
                              <Users className="w-3 h-3 inline mr-1" />
                              {event.participantCount} participants
                            </span>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="ghost" className="cyber-green">
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}