import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

interface BackButtonProps {
  fallbackPath?: string;
  className?: string;
}

export default function BackButton({ fallbackPath = "/", className = "" }: BackButtonProps) {
  const [, setLocation] = useLocation();

  const handleGoBack = () => {
    // Try to go back in browser history
    if (window.history.length > 1) {
      window.history.back();
    } else {
      // Fallback to specified path or dashboard
      setLocation(fallbackPath);
    }
  };

  return (
    <Button
      onClick={handleGoBack}
      variant="outline"
      className={`cyber-border text-green-400 hover:bg-green-400 hover:text-black transition-all duration-200 ${className}`}
    >
      <ArrowLeft className="w-4 h-4 mr-2" />
      Go Back
    </Button>
  );
}