import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Shield, Target, Users, Globe, Briefcase, BookOpen, FileText, Calendar, ArrowLeft, CheckCircle, Award, TrendingUp, Building2, Sparkles, ExternalLink, Mail, Linkedin, Instagram } from "lucide-react";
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
                <span className="text-white">The</span><span className="text-green-400">CyberConnect</span>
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

        {/* Meta Infinium Section */}
        <div className="mb-12">
          <Card className="bg-gradient-to-br from-gray-800 to-gray-900 border-green-400 border-2">
            <CardHeader className="text-center pb-4">
              <div className="flex items-center justify-center mb-3">
                <Building2 className="w-10 h-10 text-green-400 mr-3" />
                <div>
                  <CardTitle className="text-3xl text-white">About Meta Infinium</CardTitle>
                  <CardDescription className="text-green-400 text-sm mt-1">
                    Proudly developed and maintained by Meta Infinium
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-gray-300 text-lg leading-relaxed text-center max-w-4xl mx-auto">
                Meta Infinium is a cutting-edge technology company specializing in <span className="text-green-400 font-semibold">AI and Cybersecurity solutions</span>. 
                We're dedicated to building innovative platforms that empower professionals and organizations to stay ahead in the ever-evolving digital landscape.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
                <Card className="bg-gray-800/50 border-gray-700">
                  <CardHeader>
                    <CardTitle className="text-white text-lg flex items-center">
                      <Target className="w-5 h-5 mr-2 text-green-400" />
                      Our Mission
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-400 text-sm">
                      To create intelligent, secure, and scalable technology solutions that transform 
                      how people learn, work, and protect themselves in the digital world.
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-gray-800/50 border-gray-700">
                  <CardHeader>
                    <CardTitle className="text-white text-lg flex items-center">
                      <Sparkles className="w-5 h-5 mr-2 text-green-400" />
                      Core Expertise
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center">
                        <CheckCircle className="w-4 h-4 text-green-400 mr-2 flex-shrink-0" />
                        <span className="text-gray-400 text-sm">Artificial Intelligence & Machine Learning</span>
                      </div>
                      <div className="flex items-center">
                        <CheckCircle className="w-4 h-4 text-green-400 mr-2 flex-shrink-0" />
                        <span className="text-gray-400 text-sm">Cybersecurity Solutions & Threat Intelligence</span>
                      </div>
                      <div className="flex items-center">
                        <CheckCircle className="w-4 h-4 text-green-400 mr-2 flex-shrink-0" />
                        <span className="text-gray-400 text-sm">Educational Technology Platforms</span>
                      </div>
                      <div className="flex items-center">
                        <CheckCircle className="w-4 h-4 text-green-400 mr-2 flex-shrink-0" />
                        <span className="text-gray-400 text-sm">Community-Driven Innovation</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card className="bg-gray-800/50 border-gray-700 mt-6">
                <CardHeader>
                  <CardTitle className="text-white text-lg text-center">Why Meta Infinium?</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-300 leading-relaxed text-center">
                    With deep expertise in both AI and cybersecurity, Meta Infinium combines technical excellence with user-centric design. 
                    <span className="text-white"> The</span><span className="text-green-400">CyberConnect</span> represents our commitment to building 
                    the most comprehensive cybersecurity community platform, where professionals can grow their skills, find opportunities, and stay connected.
                  </p>
                </CardContent>
              </Card>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-8">
                <Button
                  variant="default"
                  size="lg"
                  className="bg-green-500 hover:bg-green-600 text-white"
                  asChild
                >
                  <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" data-testid="button-visit-meta-infinium">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Visit Meta Infinium Website
                  </a>
                </Button>
                
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="icon"
                    className="border-gray-600 text-gray-400 hover:text-white hover:border-green-400"
                    asChild
                  >
                    <a href="https://www.linkedin.com/company/meta-infinium/" target="_blank" rel="noopener noreferrer" data-testid="link-linkedin-about">
                      <Linkedin className="w-5 h-5" />
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="border-gray-600 text-gray-400 hover:text-white hover:border-green-400"
                    asChild
                  >
                    <a href="https://www.instagram.com/metainfinium/" target="_blank" rel="noopener noreferrer" data-testid="link-instagram-about">
                      <Instagram className="w-5 h-5" />
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="border-gray-600 text-gray-400 hover:text-white hover:border-green-400"
                    asChild
                  >
                    <a href="mailto:metainfinium@gmail.com" data-testid="link-email-about">
                      <Mail className="w-5 h-5" />
                    </a>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

      </main>
      
      <Footer />
    </div>
  );
}