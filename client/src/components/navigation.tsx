import { Shield, Menu, Plus, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";

export default function Navigation() {
  const { isAuthenticated, user } = useAuth();

  const signOut = async () => {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      throw new Error("Sign out failed");
    }
    window.location.href = "/";
  };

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
              <span className="text-xl font-bold matrix-glow">TheCyberConnect</span>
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
                {/* Creator Actions Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className="border-green-400 text-green-400 hover:bg-green-400 hover:text-black"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Create
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="cyber-dark cyber-border">
                    <DropdownMenuItem asChild>
                      <Link href="/create-job" className="cyber-text hover:text-green-400">
                        Post Job Opening
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-course" className="cyber-text hover:text-green-400">
                        Create Course
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-content?type=blog" className="cyber-text hover:text-green-400">
                        Create Blog
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-content?type=article" className="cyber-text hover:text-green-400">
                        Write Article
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-content?type=video" className="cyber-text hover:text-green-400">
                        Upload Video
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-content?type=writeup" className="cyber-text hover:text-green-400">
                        Share Writeup
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/create-event" className="cyber-text hover:text-green-400">
                        Create Event
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* User Profile Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="cyber-text">
                      <User className="w-4 h-4 mr-2" />
                      {(user as any)?.firstName || (user as any)?.email || "User"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="cyber-dark cyber-border">
                    <DropdownMenuItem asChild>
                      <Link href="/dashboard" className="cyber-text hover:text-green-400">
                        Dashboard
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => {
                        void signOut().catch((error: unknown) => {
                          console.error("Sign out failed", {
                            errorName: error instanceof Error ? error.name : "UnknownError",
                          });
                        });
                      }}
                      className="cyber-text hover:text-green-400 cursor-pointer"
                    >
                      Sign Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <Button
                onClick={() => window.location.href = "/login"}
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
