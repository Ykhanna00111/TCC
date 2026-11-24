import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Star, Users } from "lucide-react";
import type { Course } from "@shared/schema";

export default function CoursesSection() {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const { data: courses = [], isLoading } = useQuery<Course[]>({
    queryKey: ["/api/courses", filter !== "all" ? { isFree: filter === "free" } : {}],
    enabled: true,
  });

  const displayedCourses = showAll ? courses : courses.slice(0, 3);

  const filterButtons = [
    { key: "all", label: "All Courses" },
    { key: "Network Security", label: "Network Security" },
    { key: "Penetration Testing", label: "Penetration Testing" },
    { key: "Incident Response", label: "Incident Response" },
    { key: "Malware Analysis", label: "Malware Analysis" },
    { key: "Web Security", label: "Web Security" },
    { key: "Cryptography", label: "Cryptography" },
    { key: "Digital Forensics", label: "Digital Forensics" },
    { key: "Cloud Security", label: "Cloud Security" },
    { key: "Mobile Security", label: "Mobile Security" },
    { key: "IoT Security", label: "IoT Security" },
    { key: "DevSecOps", label: "DevSecOps" },
    { key: "Risk Management", label: "Risk Management" },
    { key: "Compliance", label: "Compliance" },
    { key: "Security Architecture", label: "Security Architecture" },
    { key: "Threat Intelligence", label: "Threat Intelligence" },
    { key: "Security Operations", label: "Security Operations" },
    { key: "Vulnerability Management", label: "Vulnerability Management" },
    { key: "Security Awareness", label: "Security Awareness" },
    { key: "Phishing", label: "Phishing" },
    { key: "Social Engineering", label: "Social Engineering" },
    { key: "Red Team", label: "Red Team" },
    { key: "Blue Team", label: "Blue Team" },
    { key: "Purple Team", label: "Purple Team" },
    { key: "OSINT", label: "OSINT" },
    { key: "Reverse Engineering", label: "Reverse Engineering" },
    { key: "Binary Analysis", label: "Binary Analysis" },
    { key: "API Security", label: "API Security" },
    { key: "Container Security", label: "Container Security" },
    { key: "Zero Trust", label: "Zero Trust" },
    { key: "Identity & Access Management", label: "Identity & Access Management" },
    { key: "SIEM/SOAR", label: "SIEM/SOAR" },
    { key: "Education", label: "Education" },
  ];

  if (isLoading) {
    return (
      <section id="courses" className="py-20 cyber-secondary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">
              <span className="matrix-glow">Learn</span> Cybersecurity
            </h2>
            <p className="text-xl cyber-muted max-w-2xl mx-auto">
              From beginner to expert - comprehensive courses for every skill level
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="cyber-dark cyber-border rounded-xl overflow-hidden animate-pulse">
                <div className="h-48 bg-gray-700"></div>
                <div className="p-6">
                  <div className="h-6 bg-gray-700 rounded mb-4"></div>
                  <div className="h-4 bg-gray-700 rounded mb-2"></div>
                  <div className="h-4 bg-gray-700 rounded w-2/3"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="courses" className="py-20 cyber-secondary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-4">
            <span className="matrix-glow">Learn</span> Cybersecurity
          </h2>
          <p className="text-xl cyber-muted max-w-2xl mx-auto">
            From beginner to expert - comprehensive courses for every skill level
          </p>
        </div>

        {/* Course Categories */}
        <div className="flex flex-wrap justify-center gap-4 mb-12">
          {filterButtons.map((button) => (
            <Button
              key={button.key}
              onClick={() => setFilter(button.key)}
              className={
                filter === button.key
                  ? "cyber-green-bg text-black px-6 py-2 rounded-full font-semibold"
                  : "border cyber-border cyber-muted px-6 py-2 rounded-full hover:border-green-400 hover:text-green-400 transition-all duration-200"
              }
              variant={filter === button.key ? "default" : "outline"}
            >
              {button.label}
            </Button>
          ))}
        </div>

        {/* Course Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {displayedCourses.length === 0 ? (
            <div className="col-span-full text-center py-12">
              <p className="text-xl cyber-muted">No courses found for the selected filter.</p>
            </div>
          ) : (
            displayedCourses.map((course) => (
              <Card key={course.id} className="cyber-dark cyber-border overflow-hidden hover:border-green-400 transition-all duration-200 hover:shadow-lg hover:shadow-green-400/10">
                <div className="h-48 bg-gradient-to-br from-green-400/20 to-blue-600/20 flex items-center justify-center">
                  <div className="text-4xl cyber-green">🛡️</div>
                </div>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-3">
                    <Badge className={course.isFree ? "cyber-green-bg text-black" : "bg-red-500 text-white"}>
                      {course.isFree ? "FREE" : `$${course.price}`}
                    </Badge>
                    <div className="flex items-center cyber-muted text-sm">
                      <Clock className="w-4 h-4 mr-1" />
                      {course.duration} hours
                    </div>
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{course.title}</h3>
                  <p className="cyber-muted mb-4">{course.description}</p>
                  <div className="flex items-center justify-between">
                    {course.rating ? (
                      <div className="flex items-center" role="img" aria-label={`Rated ${course.rating} out of 5`}>
                        <div className="flex text-green-400" aria-hidden="true">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-4 h-4 ${i < Math.floor(Number(course.rating)) ? 'fill-current' : ''}`} />
                          ))}
                        </div>
                        <span className="cyber-muted text-sm ml-2">({course.rating})</span>
                      </div>
                    ) : (
                      <span className="cyber-muted text-sm">Not rated</span>
                    )}
                    <Button className="cyber-green-bg text-black px-4 py-2 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200">
                      {course.isFree ? "Start Free" : "Enroll Now"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="text-center mt-12">
          <Button 
            onClick={() => setShowAll(!showAll)}
            variant="outline"
            className="border-green-400 text-green-400 px-8 py-3 rounded-lg font-semibold hover:bg-green-400 hover:text-black transition-all duration-200"
          >
            {showAll ? "Show Less" : `Browse All Courses (${courses.length})`}
          </Button>
        </div>
      </div>
    </section>
  );
}
