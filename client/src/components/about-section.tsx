import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Shield, Target, Users, Globe, Briefcase, BookOpen, FileText, Calendar } from "lucide-react";

export default function AboutSection() {
  return (
    <Card className="bg-gray-800 border-gray-700">
      <CardHeader>
        <CardTitle className="text-white flex items-center">
          <Shield className="w-5 h-5 mr-2 text-green-400" />
          About <span className="text-white">The</span><span className="text-green-400">CyberConnect</span>
        </CardTitle>
        <CardDescription className="text-gray-400">
          Empowering the cybersecurity community through collaboration and knowledge sharing
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Mission/Vision Statement */}
        <div className="space-y-2">
          <div className="flex items-center text-green-400 mb-2">
            <Target className="w-4 h-4 mr-2" />
            <span className="font-semibold">Our Mission</span>
          </div>
          <p className="text-gray-300 text-sm leading-relaxed">
            To create a unified platform where cybersecurity professionals can advance their careers, 
            enhance their skills, and contribute to a safer digital world through shared knowledge and collaboration.
          </p>
        </div>

        {/* Platform Offerings */}
        <div className="space-y-3">
          <div className="flex items-center text-green-400 mb-2">
            <Globe className="w-4 h-4 mr-2" />
            <span className="font-semibold">What We Offer</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center space-x-2">
              <Briefcase className="w-4 h-4 text-blue-400" />
              <span className="text-gray-300 text-sm">Job Opportunities</span>
            </div>
            <div className="flex items-center space-x-2">
              <BookOpen className="w-4 h-4 text-purple-400" />
              <span className="text-gray-300 text-sm">Expert Courses</span>
            </div>
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-yellow-400" />
              <span className="text-gray-300 text-sm">Quality Content</span>
            </div>
            <div className="flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-red-400" />
              <span className="text-gray-300 text-sm">Industry Events</span>
            </div>
          </div>
        </div>

        {/* Community Stats */}
        <div className="pt-2 border-t border-gray-700">
          <div className="flex items-center text-green-400 mb-2">
            <Users className="w-4 h-4 mr-2" />
            <span className="font-semibold">Join Our Community</span>
          </div>
          <p className="text-gray-400 text-xs">
            Connect with cybersecurity professionals, enhance your skills, and advance your career 
            in a community dedicated to securing the digital world.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}