import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Home, Info, Mail, Lock, FileText, Linkedin, Twitter, Youtube } from "lucide-react";
import { Link } from "wouter";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  const navigationLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/about", label: "About", icon: Info },
    { href: "/contact", label: "Contact", icon: Mail },
    { href: "/privacy", label: "Privacy Policy", icon: Lock },
    { href: "/terms", label: "Terms of Service", icon: FileText },
  ];

  const socialLinks = [
    { href: "https://linkedin.com/company/thecyberconnect", label: "LinkedIn", icon: Linkedin },
    { href: "https://twitter.com/thecyberconnect", label: "Twitter", icon: Twitter },
    { href: "https://youtube.com/@thecyberconnect", label: "YouTube", icon: Youtube },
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
                    <Link href={href}>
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
              <div className="grid grid-cols-2 gap-2">
                {socialLinks.slice(0, 2).map(({ href, label, icon: Icon }) => (
                  <Button
                    key={href}
                    variant="outline"
                    size="sm"
                    className="border-gray-600 text-gray-400 hover:text-white hover:bg-gray-700 hover:border-green-400"
                    asChild
                  >
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      <Icon className="w-4 h-4 mr-2" />
                      {label}
                    </a>
                  </Button>
                ))}
              </div>
              <div className="mt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-gray-600 text-gray-400 hover:text-white hover:bg-gray-700 hover:border-red-400"
                  asChild
                >
                  <a href={socialLinks[2].href} target="_blank" rel="noopener noreferrer">
                    <Youtube className="w-4 h-4 mr-2" />
                    {socialLinks[2].label}
                  </a>
                </Button>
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
          <div className="flex flex-col sm:flex-row items-center justify-center space-y-2 sm:space-y-0">
            <div className="text-gray-400 text-sm text-center">
              © {currentYear} <span className="text-white">The</span><span className="text-green-400">CyberConnect</span>. All rights reserved.
            </div>
          </div>
        </CardContent>
      </Card>
    </footer>
  );
}