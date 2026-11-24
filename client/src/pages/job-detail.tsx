import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Briefcase, MapPin, Building, DollarSign, Clock, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link, useParams } from "wouter";

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();

  const { data: job, isLoading, isError, refetch } = useQuery({
    queryKey: ['/api/jobs', id],
    queryFn: async () => {
      const res = await fetch(`/api/jobs/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch job");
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
            <p className="text-gray-400 mt-2">Loading job details...</p>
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
              <p role="alert" className="text-muted-foreground">Job details could not be loaded.</p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
                <Button variant="link" asChild><Link href="/jobs">Back to opportunities</Link></Button>
              </div>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
        <Header />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-white mb-4" data-testid="text-job-not-found">Job Not Found</h1>
            <p className="text-gray-400 mb-6">The job listing you're looking for doesn't exist.</p>
            <Button asChild data-testid="link-back-jobs">
              <Link href="/jobs">Back to Jobs</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const j = job as import("@shared/schema").Job;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Button variant="ghost" className="text-gray-400 mb-6" asChild data-testid="link-back-jobs">
          <Link href="/jobs">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Jobs
          </Link>
        </Button>

        <Card className="bg-gray-800 border-gray-700">
          <CardHeader>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1">
                <CardTitle className="text-white text-2xl mb-2" data-testid="text-job-title">{j.title}</CardTitle>
                <div className="flex items-center text-gray-400 mb-1">
                  <Building className="w-5 h-5 mr-2" />
                  <span className="text-lg" data-testid="text-job-company">{j.company}</span>
                </div>
              </div>
              {j.companyLogo && (
                <img src={j.companyLogo} alt={`${j.company} logo`} className="w-16 h-16 rounded-md object-cover" data-testid="img-company-logo" />
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center text-gray-300">
                <MapPin className="w-5 h-5 mr-3 text-green-400" />
                <span data-testid="text-job-location">{j.location}</span>
              </div>
              {j.salary && (
                <div className="flex items-center text-gray-300">
                  <DollarSign className="w-5 h-5 mr-3 text-green-400" />
                  <span className="font-semibold" data-testid="text-job-salary">{j.salary}</span>
                </div>
              )}
              <div className="flex items-center text-gray-300">
                <Briefcase className="w-5 h-5 mr-3 text-green-400" />
                <span className="capitalize" data-testid="text-job-type">{j.type}</span>
              </div>
              <div className="flex items-center text-gray-300">
                <Clock className="w-5 h-5 mr-3 text-green-400" />
                <span className="capitalize" data-testid="text-job-work-type">{j.workType}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="text-blue-400 border-blue-400">{j.type}</Badge>
              <Badge variant="outline" className="text-purple-400 border-purple-400">{j.level}</Badge>
              <Badge variant="outline" className="text-cyan-400 border-cyan-400">{j.workType}</Badge>
              {j.isActive && <Badge className="bg-green-500 text-black">Active</Badge>}
            </div>

            <div>
              <h3 className="text-white font-semibold text-lg mb-3">Description</h3>
              <p className="text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-job-description">{j.description}</p>
            </div>

            {j.requirements && (
              <div>
                <h3 className="text-white font-semibold text-lg mb-3">Requirements</h3>
                <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">{j.requirements}</p>
              </div>
            )}

            {j.createdAt && (
              <div className="text-sm text-gray-500 pt-4 border-t border-gray-700">
                Posted on {new Date(j.createdAt).toLocaleDateString()}
              </div>
            )}

            {j.externalLink && (
              <div className="pt-4">
                <Button className="w-full sm:w-auto bg-green-600" asChild data-testid="button-apply-job">
                  <a href={j.externalLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Apply Now
                  </a>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
