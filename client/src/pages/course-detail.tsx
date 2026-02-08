import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, GraduationCap, Clock, Star, Users } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";

export default function CourseDetail() {
  const { id } = useParams<{ id: string }>();

  const { data: course, isLoading } = useQuery({
    queryKey: ['/api/courses', id],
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

  if (!course) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4">Course Not Found</h1>
            <p className="text-gray-400 mb-6">The course you're looking for doesn't exist.</p>
            <Button asChild>
              <Link href="/courses">Back to Courses</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const c = course as any;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Button variant="ghost" className="text-gray-400 hover:text-white mb-6" asChild>
          <Link href="/courses">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Courses
          </Link>
        </Button>

        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <CardTitle className="text-white text-2xl mb-2">{c.title}</CardTitle>
                <p className="text-gray-400">{c.category}</p>
              </div>
              <div className="flex items-center text-yellow-400 text-lg">
                <Star className="w-5 h-5 fill-current mr-1" />
                <span>{c.rating || 'N/A'}</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex items-center text-gray-300">
                <Clock className="w-5 h-5 mr-3 text-green-400" />
                <span>{c.duration} hours</span>
              </div>
              <div className="flex items-center text-gray-300">
                <Users className="w-5 h-5 mr-3 text-green-400" />
                <span>{c.enrollmentCount} students</span>
              </div>
              <div className="flex items-center text-gray-300">
                <GraduationCap className="w-5 h-5 mr-3 text-green-400" />
                <span className="capitalize">{c.level}</span>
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
                <img src={c.imageUrl} alt={c.title} className="rounded-lg w-full max-h-96 object-cover border border-gray-700" />
              </div>
            )}

            <div>
              <h3 className="text-white font-semibold text-lg mb-3">Description</h3>
              <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">{c.description}</p>
            </div>

            {c.createdAt && (
              <div className="text-sm text-gray-500 pt-4 border-t border-gray-700">
                Published on {new Date(c.createdAt).toLocaleDateString()}
              </div>
            )}

            <div className="pt-4">
              <Button className="w-full sm:w-auto bg-green-600 hover:bg-green-700">
                <GraduationCap className="w-4 h-4 mr-2" />
                {c.isFree ? 'Start Free Course' : 'Enroll Now'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
