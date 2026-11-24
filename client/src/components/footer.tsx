import { useContext } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Home, Info, Mail, Lock, FileText, Linkedin, Instagram, Newspaper, ExternalLink, BriefcaseBusiness, CalendarDays, BookOpen, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { ApplicationShellContext } from "@/components/layout-context";

export default function Footer({ inLayout = false }: { inLayout?: boolean } = {}) {
  const shell = useContext(ApplicationShellContext);
  const currentYear = new Date().getFullYear();

  const scrollToTop = () => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior });
  };

  const navigationLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/jobs", label: "Opportunities", icon: BriefcaseBusiness },
    { href: "/events", label: "Events", icon: CalendarDays },
    { href: "/content", label: "Knowledge", icon: BookOpen },
    { href: "/about", label: "About", icon: Info },
    { href: "/news", label: "News", icon: Newspaper },
    { href: "/trust-and-safety", label: "Trust & Safety", icon: ShieldCheck },
    { href: "/contact", label: "Contact", icon: Mail },
  ];

  const socialLinks = [
    { href: "https://www.linkedin.com/company/meta-infinium/", label: "LinkedIn", icon: Linkedin },
    { href: "https://www.instagram.com/metainfinium/", label: "Instagram", icon: Instagram },
    { href: "mailto:metainfinium@gmail.com", label: "Email", icon: Mail },
  ];

  if (shell && !inLayout) return null;

  return (
    <footer className="mt-auto">
      <Card className="rounded-t-xl rounded-b-none border-0 border-t border-border bg-card shadow-none">
        <CardContent className="pt-8">
          {/* Main Footer Content */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-6">
            {/* Brand Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <Shield className="h-6 w-6 text-primary" aria-hidden="true" />
                <span className="text-xl font-semibold tracking-tight">CyberConnect</span>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Empowering cybersecurity professionals through unified access to jobs, 
                courses, content, and events in one comprehensive platform.
              </p>
              <div className="border-t border-border pt-3">
                <p className="mb-1 text-sm font-semibold text-primary">Meta Infinium product</p>
                <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
                  Empowering the cybersecurity community through innovation
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-muted-foreground"
                  asChild
                >
                  <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" data-testid="button-visit-meta-infinium">
                    <ExternalLink className="w-3 h-3 mr-1" />
                    Visit Meta Infinium
                  </a>
                </Button>
              </div>
            </div>

            {/* Navigation Links */}
            <div className="space-y-3">
              <h3 className="font-semibold">Quick Links</h3>
              <div className="space-y-2">
                {navigationLinks.map(({ href, label, icon: Icon }) => (
                  <Button
                    key={href}
                    variant="ghost"
                    size="sm"
                    className="h-8 w-full justify-start text-muted-foreground"
                    asChild
                  >
                    <Link href={href} onClick={scrollToTop}>
                      <Icon className="w-4 h-4 mr-2" />
                      {label}
                    </Link>
                  </Button>
                ))}
              </div>
            </div>

            {/* Social Media & Contact */}
            <div className="space-y-3">
              <h3 className="font-semibold">Connect With Us</h3>
              <div className="space-y-2">
                {socialLinks.map(({ href, label, icon: Icon }) => (
                  <Button
                    key={href}
                    variant="outline"
                    size="sm"
                    className="w-full text-muted-foreground"
                    asChild
                  >
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      <Icon className="w-4 h-4 mr-2" />
                      {label}
                    </a>
                  </Button>
                ))}
              </div>
              <div className="pt-2">
                <p className="text-xs text-muted-foreground">
                  Stay updated with the latest cybersecurity opportunities, 
                  courses, and industry insights.
                </p>
              </div>
            </div>
          </div>

          {/* Separator */}
          <Separator className="mb-4 bg-border" />

          {/* Bottom Section */}
          <div className="flex flex-col sm:flex-row items-center justify-between space-y-2 sm:space-y-0">
            <div className="text-center text-sm text-muted-foreground sm:text-left">
              <div>© {currentYear} <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300 transition-colors">Meta Infinium</a>. All rights reserved.</div>
              <div className="mt-1 text-xs">
                CyberConnect is a product of Meta Infinium.
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <Link 
                href="/privacy" 
                className="text-muted-foreground transition-colors hover:text-foreground"
                onClick={scrollToTop}
                data-testid="link-privacy"
              >
                <Lock className="w-3 h-3 inline mr-1" />
                Privacy Policy
              </Link>
              <Link 
                href="/terms" 
                className="text-muted-foreground transition-colors hover:text-foreground"
                onClick={scrollToTop}
                data-testid="link-terms"
              >
                <FileText className="w-3 h-3 inline mr-1" />
                Terms of Service
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </footer>
  );
}