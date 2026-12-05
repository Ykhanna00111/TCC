import { useState } from "react";
import { Link } from "wouter";
import { Menu, Shield, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/theme-toggle";
import { useAuth } from "@/hooks/useAuth";
import { getRoleHomePath } from "@shared/auth-routing";

const publicLinks = [
  { href: "/jobs", label: "Opportunities" },
  { href: "/professionals", label: "Professionals" },
  { href: "/organizations", label: "Organizations" },
  { href: "/events", label: "Events" },
  { href: "/content", label: "Knowledge" },
  { href: "/about", label: "About" },
  { href: "/trust-and-safety", label: "Trust & Safety" },
];

export default function Navigation() {
  const { isAuthenticated, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dashboardPath = getRoleHomePath(user?.role);

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-card" aria-label="Primary">
      <div className="mx-auto max-w-wide px-gutter">
        <div className="flex justify-between items-center min-h-16 gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0" aria-label="CyberConnect home">
            <Shield className="cyber-green h-6 w-6" aria-hidden="true" />
            <span className="text-xl font-semibold tracking-tight">CyberConnect</span>
          </Link>

          <div className="hidden xl:flex items-center gap-6">
            {publicLinks.map(({ href, label }) => (
              <Link key={href} href={href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                {label}
              </Link>
            ))}
          </div>

          <div className="hidden xl:flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Button variant="ghost" asChild>
                  <Link href={dashboardPath}>Workspace</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/profile">Profile</Link>
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link href="/register">Create account</Link>
                </Button>
              </>
            )}
            <ThemeToggle />
          </div>

          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground xl:hidden"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>

        <div id="public-mobile-navigation" hidden={!mobileMenuOpen} className="space-y-1 border-t border-border py-3 xl:hidden">
            {publicLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {label}
              </Link>
            ))}
            <div className="flex gap-2 px-3 pt-2">
              {isAuthenticated ? (
                <Button variant="outline" className="flex-1" asChild>
                  <Link href={dashboardPath} onClick={() => setMobileMenuOpen(false)}>Workspace</Link>
                </Button>
              ) : (
                <>
                  <Button variant="ghost" className="flex-1" asChild>
                    <Link href="/login" onClick={() => setMobileMenuOpen(false)}>Sign in</Link>
                  </Button>
                  <Button className="flex-1" asChild>
                    <Link href="/register" onClick={() => setMobileMenuOpen(false)}>Create account</Link>
                  </Button>
                </>
              )}
              <ThemeToggle />
            </div>
        </div>
      </div>
    </nav>
  );
}
