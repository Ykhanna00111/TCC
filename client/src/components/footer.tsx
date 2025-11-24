import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Home, Info, Mail, Lock, FileText, Linkedin, Instagram, Newspaper, ExternalLink } from "lucide-react";
import { Link } from "wouter";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  const navigationLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/about", label: "About", icon: Info },
    { href: "/news", label: "News", icon: Newspaper },
  ];

  const socialLinks = [
    { href: "https://www.linkedin.com/company/meta-infinium/", label: "LinkedIn", icon: Linkedin },
    { href: "https://www.instagram.com/metainfinium/", label: "Instagram", icon: Instagram },
    { href: "mailto:metainfinium@gmail.com", label: "Email", icon: Mail },
  ];

  return (
    <footer className="mt-auto">
      <Card className="bg-gray-800 border-gray-700 rounded-t-lg rounded-b-none">
        <CardContent className="pt-6">
          {/* Main Footer Content */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-6">
            {/* Brand Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <Shield className="w-6 h-6 text-green-400" />
                <span className="text-xl font-bold">
                  <span className="text-white">The</span>
                  <span className="text-green-400">CyberConnect</span>
                </span>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed">
                Empowering cybersecurity professionals through unified access to jobs, 
                courses, content, and events in one comprehensive platform.
              </p>
              <div className="pt-2 border-t border-gray-700">
                <p className="text-green-400 text-sm font-semibold mb-1">A Meta Infinium Product</p>
                <p className="text-gray-500 text-xs leading-relaxed mb-2">
                  Empowering the cybersecurity community through innovation
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-gray-600 text-gray-400 hover:text-white hover:bg-gray-700 hover:border-green-400 text-xs h-8"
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
              <h3 className="text-white font-semibold">Quick Links</h3>
              <div className="space-y-2">
                {navigationLinks.map(({ href, label, icon: Icon }) => (
                  <Button
                    key={href}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-gray-400 hover:text-white hover:bg-gray-700 h-8"
                    asChild
                  >
                    <Link href={href} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
                      <Icon className="w-4 h-4 mr-2" />
                      {label}
                    </Link>
                  </Button>
                ))}
              </div>
            </div>

            {/* Social Media & Contact */}
            <div className="space-y-3">
              <h3 className="text-white font-semibold">Connect With Us</h3>
              <div className="space-y-2">
                {socialLinks.map(({ href, label, icon: Icon }) => (
                  <Button
                    key={href}
                    variant="outline"
                    size="sm"
                    className="w-full border-gray-600 text-gray-400 hover:text-white hover:bg-gray-700 hover:border-green-400"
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
                <p className="text-gray-400 text-xs">
                  Stay updated with the latest cybersecurity opportunities, 
                  courses, and industry insights.
                </p>
              </div>
            </div>
          </div>

          {/* Separator */}
          <Separator className="bg-gray-700 mb-4" />

          {/* Bottom Section */}
          <div className="flex flex-col sm:flex-row items-center justify-between space-y-2 sm:space-y-0">
            <div className="text-gray-400 text-sm text-center sm:text-left">
              <div>© {currentYear} <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300 transition-colors">Meta Infinium</a>. All rights reserved.</div>
              <div className="text-xs text-gray-500 mt-1">
                <span className="text-white">The</span><span className="text-green-400">CyberConnect</span> is a product of Meta Infinium.
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <Link 
                href="/privacy" 
                className="text-gray-400 hover:text-white transition-colors"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                data-testid="link-privacy"
              >
                <Lock className="w-3 h-3 inline mr-1" />
                Privacy Policy
              </Link>
              <Link 
                href="/terms" 
                className="text-gray-400 hover:text-white transition-colors"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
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