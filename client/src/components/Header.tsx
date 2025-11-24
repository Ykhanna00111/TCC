import { useState } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";

export default function Header() {
  const { user } = useAuth();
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

  return (
    <header className="bg-black border-b border-gray-800 px-4 sm:px-6 py-3 sm:py-4">
      <style>{`
        .header-logo-container {
          perspective: none;
          display: inline-block;
        }
        
        .header-logo-flip {
          animation: headerLogoFlip 4s linear infinite;
          transform-style: preserve-3d;
          position: relative;
          display: block;
          width: 56px;
          height: 56px;
        }
        
        @media (min-width: 640px) {
          .header-logo-flip {
            width: 64px;
            height: 64px;
          }
        }
        
        .header-logo-front, .header-logo-back {
          position: absolute;
          top: 0;
          left: 0;
          backface-visibility: hidden;
          width: 100%;
          height: 100%;
        }
        
        .header-logo-back {
          transform: rotateY(180deg);
        }
        
        @keyframes headerLogoFlip {
          0% {
            transform: rotateY(0deg);
          }
          100% {
            transform: rotateY(360deg);
          }
        }
      `}</style>
      
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center space-x-2 sm:space-x-3">
            <div className="header-logo-container">
              <div className="header-logo-flip">
                <img 
                  src={logoPath} 
                  alt="TheCyberConnect Logo" 
                  className="header-logo-front w-14 h-14 sm:w-16 sm:h-16 object-contain"
                />
                <img 
                  src={logoPath} 
                  alt="TheCyberConnect Logo" 
                  className="header-logo-back w-14 h-14 sm:w-16 sm:h-16 object-contain"
                />
              </div>
            </div>
            <div>
              <h1 className="text-base sm:text-xl font-bold">
                <span className="text-white">The</span><span className="text-green-400">CyberConnect</span>
              </h1>
              <p className="text-[10px] sm:text-xs text-gray-400 hidden xs:block">Cybersecurity Community Platform</p>
              <a 
                href="https://www.metainfinium.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[9px] sm:text-[10px] text-gray-500 hover:text-green-400 transition-colors hidden xs:block"
                onClick={(e) => e.stopPropagation()}
                data-testid="link-meta-infinium"
              >
                Powered by Meta Infinium
              </a>
            </div>
          </Link>
          
          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center space-x-2 xl:space-x-4">
            {user && (
              <div className="text-sm text-gray-300 mr-2">
                Welcome, <span className="text-green-400">{(user as any).firstName || (user as any).email}</span>
                {(user as any).role === 'creator' ? <span className="ml-2 px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded">Creator</span> : null}
              </div>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-gray-300 hover:text-white"
              asChild
            >
              <Link href="/about">
                About
              </Link>
            </Button>
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-gray-300 hover:text-white"
              asChild
            >
              <Link href="/news">
                News
              </Link>
            </Button>
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-gray-300 hover:text-white"
              asChild
            >
              <Link href={(user as any)?.role === 'creator' ? '/creator-profile' : '/profile'}>
                Profile
              </Link>
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="text-gray-300 border-gray-600 hover:bg-gray-800"
              data-testid="button-logout"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>

          {/* Mobile Menu Button */}
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden text-gray-300 hover:text-white"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            data-testid="button-mobile-menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </Button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-4 pb-4 border-t border-gray-800 pt-4 space-y-2">
            {user && (
              <div className="text-sm text-gray-300 mb-3 pb-3 border-b border-gray-800">
                Welcome, <span className="text-green-400">{(user as any).firstName || (user as any).email}</span>
                {(user as any).role === 'creator' ? <span className="ml-2 px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded">Creator</span> : null}
              </div>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-gray-300 hover:text-white hover:bg-gray-800"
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
              className="w-full justify-start text-gray-300 hover:text-white hover:bg-gray-800"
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
              className="w-full justify-start text-gray-300 hover:text-white hover:bg-gray-800"
              asChild
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href={(user as any)?.role === 'creator' ? '/creator-profile' : '/profile'}>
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
              className="w-full justify-start text-gray-300 border-gray-600 hover:bg-gray-800"
              data-testid="button-logout-mobile"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}