import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Shield, Target, Users, Globe, Briefcase, BookOpen, FileText, Calendar, ArrowLeft, CheckCircle, Award, TrendingUp } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";

export default function About() {
  const features = [
    {
      icon: Briefcase,
      title: "Job Opportunities",
      description: "Access exclusive cybersecurity job postings from top companies and startups worldwide.",
      color: "text-blue-400"
    },
    {
      icon: BookOpen,
      title: "Expert Courses",
      description: "Learn from industry professionals with hands-on courses covering all cybersecurity domains.",
      color: "text-purple-400"
    },
    {
      icon: FileText,
      title: "Quality Content",
      description: "Share and discover tutorials, writeups, research papers, and educational resources.",
      color: "text-yellow-400"
    },
    {
      icon: Calendar,
      title: "Industry Events",
      description: "Stay updated with CTFs, conferences, hackathons, and networking opportunities.",
      color: "text-red-400"
    }
  ];

  const stats = [
    { number: "10,000+", label: "Active Members", icon: Users },
    { number: "500+", label: "Job Postings", icon: Briefcase },
    { number: "200+", label: "Courses Available", icon: BookOpen },
    { number: "1,000+", label: "Content Pieces", icon: FileText }
  ];

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back Button */}
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
        </div>

        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-6">
            <Shield className="w-16 h-16 text-green-400 mr-4" />
            <div>
              <h1 className="text-5xl font-bold">
                <span className="text-white">Cyber</span><span className="text-green-400">InfoSec</span>
              </h1>
              <p className="text-xl text-gray-400 mt-2">Cybersecurity Community Platform</p>
            </div>
          </div>
        </div>

        {/* Mission Section */}
        <div className="mb-12">
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader className="text-center">
              <CardTitle className="text-white flex items-center justify-center text-2xl">
                <Target className="w-6 h-6 mr-2 text-green-400" />
                Our Mission
              </CardTitle>
            </CardHeader>
            <CardContent className="text-center">
              <p className="text-gray-300 text-lg leading-relaxed max-w-4xl mx-auto">
                To create a unified platform where cybersecurity professionals can advance their careers, 
                enhance their skills, and contribute to a safer digital world through shared knowledge and collaboration. 
                We believe in empowering the cybersecurity community by providing access to opportunities, education, 
                and resources that drive both individual growth and collective security excellence.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Features Section */}
        <div className="mb-12">
          <h2 className="text-3xl font-bold text-white text-center mb-8">What We Offer</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => {
              const IconComponent = feature.icon;
              return (
                <Card key={index} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
                  <CardHeader className="text-center">
                    <IconComponent className={`w-8 h-8 mx-auto mb-2 ${feature.color}`} />
                    <CardTitle className="text-white text-lg">{feature.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-400 text-sm text-center">{feature.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Stats Section */}
        <div className="mb-12">
          <Card className="bg-gradient-to-r from-gray-800 to-gray-900 border-green-400">
            <CardHeader className="text-center">
              <CardTitle className="text-white text-2xl mb-2">Community Impact</CardTitle>
              <CardDescription className="text-gray-400">
                Building the largest cybersecurity community platform
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {stats.map((stat, index) => {
                  const IconComponent = stat.icon;
                  return (
                    <div key={index} className="text-center">
                      <IconComponent className="w-6 h-6 mx-auto mb-2 text-green-400" />
                      <div className="text-2xl font-bold text-white">{stat.number}</div>
                      <div className="text-sm text-gray-400">{stat.label}</div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Vision Section */}
        <div className="mb-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <Globe className="w-5 h-5 mr-2 text-green-400" />
                  Our Vision
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-300 leading-relaxed">
                  To become the world's leading platform for cybersecurity professionals, 
                  fostering innovation, collaboration, and continuous learning. We envision 
                  a future where every cybersecurity professional has access to the tools, 
                  knowledge, and opportunities they need to protect our digital world.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <Award className="w-5 h-5 mr-2 text-green-400" />
                  Our Values
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center">
                    <CheckCircle className="w-4 h-4 text-green-400 mr-2" />
                    <span className="text-gray-300 text-sm">Community-first approach</span>
                  </div>
                  <div className="flex items-center">
                    <CheckCircle className="w-4 h-4 text-green-400 mr-2" />
                    <span className="text-gray-300 text-sm">Quality over quantity</span>
                  </div>
                  <div className="flex items-center">
                    <CheckCircle className="w-4 h-4 text-green-400 mr-2" />
                    <span className="text-gray-300 text-sm">Continuous learning</span>
                  </div>
                  <div className="flex items-center">
                    <CheckCircle className="w-4 h-4 text-green-400 mr-2" />
                    <span className="text-gray-300 text-sm">Ethical security practices</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Call to Action */}
        <div className="text-center">
          <Card className="bg-gradient-to-r from-green-900/50 to-gray-800 border-green-400">
            <CardContent className="pt-6">
              <h2 className="text-2xl font-bold text-white mb-4">Join Our Community</h2>
              <p className="text-gray-300 mb-6 max-w-2xl mx-auto">
                Ready to advance your cybersecurity career? Connect with professionals, 
                enhance your skills, and make an impact in the security community.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button className="bg-green-600 hover:bg-green-700 text-white" asChild>
                  <Link href="/dashboard">
                    <TrendingUp className="w-4 h-4 mr-2" />
                    Get Started
                  </Link>
                </Button>
                <Button variant="outline" className="border-green-400 text-green-400 hover:bg-green-400 hover:text-black" asChild>
                  <Link href="/jobs">
                    <Briefcase className="w-4 h-4 mr-2" />
                    Browse Jobs
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}