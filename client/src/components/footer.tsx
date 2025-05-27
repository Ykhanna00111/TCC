import { Shield } from "lucide-react";
import { FaTwitter, FaLinkedin, FaGithub, FaDiscord } from "react-icons/fa";

export default function Footer() {
  return (
    <footer className="cyber-secondary border-t cyber-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center mb-6">
              <Shield className="cyber-green text-2xl mr-3" />
              <span className="text-xl font-bold matrix-glow">CyberInfoSec</span>
            </div>
            <p className="cyber-muted mb-6">
              Your complete cybersecurity platform for jobs, courses, content, events, and news.
            </p>
            <div className="flex space-x-4">
              <a href="#" className="cyber-muted hover:text-green-400 transition-colors">
                <FaTwitter className="text-xl" />
              </a>
              <a href="#" className="cyber-muted hover:text-green-400 transition-colors">
                <FaLinkedin className="text-xl" />
              </a>
              <a href="#" className="cyber-muted hover:text-green-400 transition-colors">
                <FaGithub className="text-xl" />
              </a>
              <a href="#" className="cyber-muted hover:text-green-400 transition-colors">
                <FaDiscord className="text-xl" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-semibold cyber-text mb-4">Platform</h3>
            <ul className="space-y-2">
              <li><a href="#jobs" className="cyber-muted hover:text-green-400 transition-colors">Browse Jobs</a></li>
              <li><a href="#courses" className="cyber-muted hover:text-green-400 transition-colors">Free Courses</a></li>
              <li><a href="#courses" className="cyber-muted hover:text-green-400 transition-colors">Premium Courses</a></li>
              <li><a href="#content" className="cyber-muted hover:text-green-400 transition-colors">Upload Content</a></li>
              <li><a href="#events" className="cyber-muted hover:text-green-400 transition-colors">Events Calendar</a></li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold cyber-text mb-4">Resources</h3>
            <ul className="space-y-2">
              <li><a href="#news" className="cyber-muted hover:text-green-400 transition-colors">Latest News</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Career Guide</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Certification Paths</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Community Forum</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Help Center</a></li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold cyber-text mb-4">Company</h3>
            <ul className="space-y-2">
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">About Us</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Contact</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Privacy Policy</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Terms of Service</a></li>
              <li><a href="#" className="cyber-muted hover:text-green-400 transition-colors">Security</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t cyber-border mt-12 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <p className="cyber-muted">© 2024 CyberInfoSec. All rights reserved.</p>
            <p className="cyber-muted mt-4 md:mt-0">
              Built with <span className="cyber-green">♦</span> for the cybersecurity community
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
