import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, GraduationCap, Clock, Star, Users, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";

export default function CourseDetail() {
  const { id } = useParams<{ id: string }>();

  const { data: course, isLoading, isError, refetch } = useQuery({
    queryKey: ['/api/courses', id],
    queryFn: async () => {
      const res = await fetch(`/api/courses/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch course");
      return res.json();
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400 mx-auto"></div>
            <p className="text-gray-400 mt-2">Loading course details...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-gutter py-section flex-1">
          <Card className="bg-card border-border">
            <CardContent className="flex flex-col items-start gap-4 py-8">
              <p role="alert" className="text-muted-foreground">Course details could not be loaded.</p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
                <Button variant="link" asChild><Link href="/courses">Back to courses</Link></Button>
              </div>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4" data-testid="text-course-not-found">Course Not Found</h1>
            <p className="text-gray-400 mb-6">The course you're looking for doesn't exist.</p>
            <Button asChild data-testid="link-back-courses">
              <Link href="/courses">Back to Courses</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const c = course as import("@shared/schema").Course;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Button variant="ghost" className="text-gray-400 mb-6" asChild data-testid="link-back-courses">
          <Link href="/courses">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Courses
          </Link>
        </Button>

        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1">
                <CardTitle className="text-white text-2xl mb-2" data-testid="text-course-title">{c.title}</CardTitle>
                <p className="text-gray-400">{c.category}</p>
              </div>
              <div className="flex items-center text-yellow-400 text-lg">
                <Star className="w-5 h-5 fill-current mr-1" />
                <span data-testid="text-course-rating">{c.rating || 'N/A'}</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex items-center text-gray-300">
                <Clock className="w-5 h-5 mr-3 text-green-400" />
                <span data-testid="text-course-duration">{c.duration} hours</span>
              </div>
              <div className="flex items-center text-gray-300">
                <Users className="w-5 h-5 mr-3 text-green-400" />
                <span data-testid="text-course-enrollment">{c.enrollmentCount} students</span>
              </div>
              <div className="flex items-center text-gray-300">
                <GraduationCap className="w-5 h-5 mr-3 text-green-400" />
                <span className="capitalize" data-testid="text-course-level">{c.level}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="text-blue-400 border-blue-400">{c.level}</Badge>
              <Badge variant="outline" className="text-purple-400 border-purple-400">{c.category}</Badge>
              {c.isFree ? (
                <Badge className="bg-green-500 text-black">FREE</Badge>
              ) : (
                <Badge variant="outline" className="text-green-400 border-green-400">${c.price}</Badge>
              )}
            </div>

            {c.imageUrl && (
              <div className="mb-6">
                <img src={c.imageUrl} alt={c.title} className="rounded-md w-full max-h-96 object-cover border border-gray-700" data-testid="img-course" />
              </div>
            )}

            <div>
              <h3 className="text-white font-semibold text-lg mb-3">Description</h3>
              <p className="text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-course-description">{c.description}</p>
            </div>

            {c.createdAt && (
              <div className="text-sm text-gray-500 pt-4 border-t border-gray-700">
                Published on {new Date(c.createdAt).toLocaleDateString()}
              </div>
            )}

            <div className="pt-4">
              {c.externalLink ? (
                <Button className="w-full sm:w-auto bg-green-600" asChild data-testid="button-course-provider">
                  <a href={c.externalLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Visit course provider
                  </a>
                </Button>
              ) : (
                <p className="text-sm text-gray-400">
                  No external enrollment destination is available for this course.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
