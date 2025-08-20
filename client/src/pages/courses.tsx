import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GraduationCap, Clock, Star, Users } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import BackButton from "@/components/back-button";
import { useState } from "react";

export default function CoursesPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [priceFilter, setPriceFilter] = useState("all");

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ['/api/courses'],
  });

  const filteredCourses = (courses as any[]).filter(course => {
    const matchesSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         course.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === "all" || course.category === categoryFilter;
    const matchesLevel = levelFilter === "all" || course.level === levelFilter;
    const matchesPrice = priceFilter === "all" || 
                        (priceFilter === "free" && course.isFree) ||
                        (priceFilter === "paid" && !course.isFree);
    
    return matchesSearch && matchesCategory && matchesLevel && matchesPrice;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-green-400 text-4xl mb-4">⟨⟩</div>
            <div>Loading courses...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="mb-8">
          <BackButton className="mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">Cybersecurity Courses</h1>
          <p className="text-gray-400">Learn from industry experts and advance your cybersecurity skills</p>
        </div>

        {/* Search and Filters */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
          <Input
            placeholder="Search courses..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-gray-800 border-gray-700 text-white"
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="Network Security">Network Security</SelectItem>
              <SelectItem value="Penetration Testing">Penetration Testing</SelectItem>
              <SelectItem value="Incident Response">Incident Response</SelectItem>
              <SelectItem value="Malware Analysis">Malware Analysis</SelectItem>
              <SelectItem value="Web Security">Web Security</SelectItem>
              <SelectItem value="Cryptography">Cryptography</SelectItem>
              <SelectItem value="Digital Forensics">Digital Forensics</SelectItem>
              <SelectItem value="Cloud Security">Cloud Security</SelectItem>
              <SelectItem value="Mobile Security">Mobile Security</SelectItem>
              <SelectItem value="IoT Security">IoT Security</SelectItem>
              <SelectItem value="DevSecOps">DevSecOps</SelectItem>
              <SelectItem value="Risk Management">Risk Management</SelectItem>
              <SelectItem value="Compliance">Compliance</SelectItem>
              <SelectItem value="Security Architecture">Security Architecture</SelectItem>
              <SelectItem value="Threat Intelligence">Threat Intelligence</SelectItem>
              <SelectItem value="Security Operations">Security Operations</SelectItem>
              <SelectItem value="Vulnerability Management">Vulnerability Management</SelectItem>
              <SelectItem value="Security Awareness">Security Awareness</SelectItem>
              <SelectItem value="Phishing">Phishing</SelectItem>
              <SelectItem value="Social Engineering">Social Engineering</SelectItem>
              <SelectItem value="Red Team">Red Team</SelectItem>
              <SelectItem value="Blue Team">Blue Team</SelectItem>
              <SelectItem value="Purple Team">Purple Team</SelectItem>
              <SelectItem value="OSINT">OSINT</SelectItem>
              <SelectItem value="Reverse Engineering">Reverse Engineering</SelectItem>
              <SelectItem value="Binary Analysis">Binary Analysis</SelectItem>
              <SelectItem value="API Security">API Security</SelectItem>
              <SelectItem value="Container Security">Container Security</SelectItem>
              <SelectItem value="Zero Trust">Zero Trust</SelectItem>
              <SelectItem value="Identity & Access Management">Identity & Access Management</SelectItem>
              <SelectItem value="SIEM/SOAR">SIEM/SOAR</SelectItem>
              <SelectItem value="Education">Education</SelectItem>
            </SelectContent>
          </Select>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              <SelectItem value="beginner">Beginner</SelectItem>
              <SelectItem value="intermediate">Intermediate</SelectItem>
              <SelectItem value="advanced">Advanced</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priceFilter} onValueChange={setPriceFilter}>
            <SelectTrigger className="bg-gray-800 border-gray-700 text-white">
              <SelectValue placeholder="Price" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Courses</SelectItem>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
            </SelectContent>
          </Select>
          <Button 
            variant="outline" 
            onClick={() => {
              setSearchTerm("");
              setCategoryFilter("all");
              setLevelFilter("all");
              setPriceFilter("all");
            }}
            className="border-gray-700 text-gray-300 hover:bg-gray-800"
          >
            Clear Filters
          </Button>
        </div>

        {/* Courses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course: any) => (
            <Card key={course.id} className="bg-gray-800 border-gray-700 hover:border-green-400 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-white text-lg">{course.title}</CardTitle>
                    <CardDescription className="text-gray-400 mt-1">
                      {course.category}
                    </CardDescription>
                  </div>
                  <div className="flex items-center text-yellow-400">
                    <Star className="w-4 h-4 fill-current" />
                    <span className="ml-1 text-sm">{course.rating}</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-300 text-sm line-clamp-3">
                  {course.description}
                </p>

                <div className="flex items-center justify-between text-sm text-gray-400">
                  <div className="flex items-center">
                    <Clock className="w-4 h-4 mr-1" />
                    <span>{course.duration} hours</span>
                  </div>
                  <div className="flex items-center">
                    <Users className="w-4 h-4 mr-1" />
                    <span>{course.enrollmentCount} students</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-blue-400 border-blue-400">
                    {course.level}
                  </Badge>
                  {course.isFree ? (
                    <Badge className="bg-green-500 text-black">
                      FREE
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-green-400 border-green-400">
                      ${course.price}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center text-gray-400 text-sm">
                  <span>Students: {course.enrollmentCount}</span>
                </div>

                <Button 
                  className="w-full bg-green-600 hover:bg-green-700"
                  onClick={() => alert(`Course Details for: ${course.title}\n\nCategory: ${course.category}\nLevel: ${course.level}\nDuration: ${course.duration} hours\nPrice: ${course.isFree ? 'Free' : '$' + course.price}\nRating: ${course.rating}/5\nStudents: ${course.enrollmentCount}\n\nDescription: ${course.description}`)}
                >
                  <GraduationCap className="w-4 h-4 mr-2" />
                  {course.isFree ? 'Start Free Course' : 'Enroll Now'}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredCourses.length === 0 && (
          <div className="text-center py-12">
            <GraduationCap className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No courses found</h3>
            <p className="text-gray-500">Try adjusting your search criteria</p>
          </div>
        )}
      </main>
      
      <Footer />
    </div>
  );
}