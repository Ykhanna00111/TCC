import { useContext, useState } from "react";
import { LogOut, Menu, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";
import { ApplicationShellContext } from "@/components/layout-context";
import { getRoleHomePath } from "@shared/auth-routing";
import ThemeToggle from "@/components/theme-toggle";

export default function Header({ inLayout = false }: { inLayout?: boolean }) {
  const { user } = useAuth();
  const shell = useContext(ApplicationShellContext);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      queryClient.clear();
      window.location.href = '/';
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (shell && !inLayout) return null;

  return (
    <header className="border-b border-border bg-card px-gutter py-3">
      <div className="mx-auto max-w-wide">
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href={getRoleHomePath(user?.role)} className="flex min-w-0 items-center gap-2 sm:gap-3">
              <img src={logoPath} alt="" aria-hidden="true" className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12" />
              <div>
                <span className="text-base font-semibold tracking-tight sm:text-xl">CyberConnect</span>
                <p className="text-[10px] text-muted-foreground sm:text-xs">Cybersecurity professional network</p>
              </div>
            </Link>
            <a
              href="https://www.metainfinium.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden text-[10px] text-muted-foreground transition-colors hover:text-foreground 2xl:inline"
              data-testid="link-meta-infinium"
            >
              Powered by Meta Infinium
            </a>
          </div>
          
          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center space-x-2 xl:space-x-4">
            {user && (
              <div className="mr-2 text-sm text-muted-foreground">
                Welcome, <span className="text-foreground">{user.firstName || user.email}</span>
                {user.role === 'creator' ? <span className="ml-2 rounded bg-accent px-2 py-1 text-xs text-accent-foreground">Creator</span> : null}
              </div>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href="/about">
                About
              </Link>
            </Button>

            {(user?.role === "creator" || user?.role === "admin") && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Plus className="w-4 h-4 mr-2" />
                    Create
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem asChild><Link href="/create-job">Post a job</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/create-course">Create a course</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/create-content">Create content</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/create-event">Create an event</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/my-content">Manage my content</Link></DropdownMenuItem>
                  {user.role === "creator" && (
                    <DropdownMenuItem asChild><Link href="/content-status">Submission status</Link></DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href={getRoleHomePath(user?.role)}>Workspace</Link>
            </Button>

            {user && (
              <>
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground" asChild>
                  <Link href="/my-applications">My applications</Link>
                </Button>
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground" asChild>
                  <Link href="/employer/dashboard">Employer workspace</Link>
                </Button>
              </>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href="/news">
                News
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href="/professionals">Professionals</Link>
            </Button>

            <Button 
              variant="ghost" 
              size="sm" 
              className="text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href={user?.role === 'creator' ? '/creator-profile' : '/profile'}>
                Profile
              </Link>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="text-muted-foreground"
              data-testid="button-logout"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
            <ThemeToggle />

          </div>

          {/* Mobile Menu Button */}
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground lg:hidden"
            aria-label={mobileMenuOpen ? "Close workspace navigation" : "Open workspace navigation"}
            aria-expanded={mobileMenuOpen}
            aria-controls="workspace-mobile-navigation"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            data-testid="button-mobile-menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </Button>
        </div>

        {/* Mobile Menu */}
        <div id="workspace-mobile-navigation" hidden={!mobileMenuOpen} className="mt-4 space-y-2 border-t border-border pt-4 pb-4 lg:hidden">
            {user && (
              <div className="mb-3 border-b border-border pb-3 text-sm text-muted-foreground">
                Welcome, <span className="text-foreground">{user.firstName || user.email}</span>
                {user.role === 'creator' ? <span className="ml-2 rounded bg-accent px-2 py-1 text-xs text-accent-foreground">Creator</span> : null}
              </div>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-muted-foreground hover:text-foreground"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href="/about">
                About
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-muted-foreground hover:text-foreground"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href={getRoleHomePath(user?.role)}>Workspace</Link>
            </Button>

            {user && (
              <>
                <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground hover:text-foreground" asChild onClick={() => setMobileMenuOpen(false)}>
                  <Link href="/my-applications">My applications</Link>
                </Button>
                <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground hover:text-foreground" asChild onClick={() => setMobileMenuOpen(false)}>
                  <Link href="/employer/dashboard">Employer workspace</Link>
                </Button>
              </>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-muted-foreground hover:text-foreground"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href="/news">
                News
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-muted-foreground hover:text-foreground"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href="/professionals">Professionals</Link>
            </Button>

            {(user?.role === "creator" || user?.role === "admin") && (
              <div className="my-2 border-y border-border py-2">
                {[
                  ["/create-job", "Post a job"],
                  ["/create-course", "Create a course"],
                  ["/create-content", "Create content"],
                  ["/create-event", "Create an event"],
                  ["/my-content", "Manage my content"],
                  ...(user.role === "creator" ? [["/content-status", "Submission status"]] : []),
                ].map(([href, label]) => (
                  <Button
                    key={href}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-muted-foreground hover:text-foreground"
                    asChild
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Link href={href}>{label}</Link>
                  </Button>
                ))}
              </div>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-muted-foreground hover:text-foreground"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href={user?.role === 'creator' ? '/creator-profile' : '/profile'}>
                Profile
              </Link>
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMobileMenuOpen(false);
                handleLogout();
              }}
              className="w-full justify-start text-muted-foreground"
              data-testid="button-logout-mobile"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          <div className="flex items-center justify-between border-t border-border pt-2 text-sm text-muted-foreground">
            <span>Appearance</span>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}