import { Shield, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

export default function Navigation() {
  const { isAuthenticated, user } = useAuth();

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <nav className="cyber-secondary border-b cyber-border sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-8">
            <div className="flex items-center">
              <Shield className="cyber-green text-2xl mr-3" />
              <span className="text-xl font-bold matrix-glow">CyberSecHub</span>
            </div>
            <div className="hidden md:flex space-x-6">
              <button 
                onClick={() => scrollToSection("jobs")}
                className="cyber-muted hover:text-green-400 transition-colors duration-200"
              >
                Jobs
              </button>
              <button 
                onClick={() => scrollToSection("courses")}
                className="cyber-muted hover:text-green-400 transition-colors duration-200"
              >
                Courses
              </button>
              <button 
                onClick={() => scrollToSection("content")}
                className="cyber-muted hover:text-green-400 transition-colors duration-200"
              >
                Content
              </button>
              <button 
                onClick={() => scrollToSection("events")}
                className="cyber-muted hover:text-green-400 transition-colors duration-200"
              >
                Events
              </button>
              <button 
                onClick={() => scrollToSection("news")}
                className="cyber-muted hover:text-green-400 transition-colors duration-200"
              >
                News
              </button>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            {isAuthenticated ? (
              <div className="flex items-center space-x-4">
                <span className="cyber-text">Welcome, {user?.firstName || user?.email}</span>
                <Button
                  onClick={() => window.location.href = "/api/logout"}
                  variant="outline"
                  className="border-green-400 text-green-400 hover:bg-green-400 hover:text-black"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <Button
                onClick={() => window.location.href = "/api/login"}
                className="cyber-green-bg text-black px-4 py-2 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200"
              >
                Sign In
              </Button>
            )}
            <Button variant="ghost" className="md:hidden cyber-green">
              <Menu className="text-xl" />
            </Button>
          </div>
        </div>
      </div>
    </nav>
  );
}
