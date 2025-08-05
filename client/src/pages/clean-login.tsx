import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import logoPath from "@assets/Elegant_Cybersecurity_Logo_with_Metallic_Silver_Accents-removebg-preview_1754389111349.png";

export default function CleanLogin() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    role: 'user' as 'user' | 'creator'
  });

  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin 
        ? { email: formData.email, password: formData.password }
        : formData;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: isLogin ? "Login Successful" : "Account Created",
          description: `Welcome to CyberInfoSec!`,
        });
        
        // Invalidate auth query to trigger re-authentication check
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        
        // Small delay for better UX
        setTimeout(() => {
          window.location.reload();
        }, 500);
      } else {
        toast({
          title: "Error",
          description: data.message || "Something went wrong",
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Network error. Please try again.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex items-center justify-center px-4">
      <style>{`
        .logo-container {
          perspective: 1000px;
        }
        
        .logo-flip {
          animation: logoFlip 4s linear infinite;
          transform-style: preserve-3d;
          position: relative;
        }
        
        .logo-front, .logo-back {
          position: absolute;
          top: 0;
          left: 0;
          backface-visibility: hidden;
        }
        
        .logo-back {
          transform: rotateY(180deg);
        }
        
        @keyframes logoFlip {
          0% {
            transform: rotateY(0deg);
          }
          100% {
            transform: rotateY(360deg);
          }
        }
      `}</style>
      <div className="w-full max-w-md space-y-8">
        {/* Company Header */}
        <div className="text-center space-y-6">
          <div className="flex items-center justify-center">
            <div className="logo-container">
              <div className="logo-flip w-32 h-32">
                <img 
                  src={logoPath} 
                  alt="CyberInfoSec Logo" 
                  className="logo-front w-32 h-32 object-contain"
                />
                <img 
                  src={logoPath} 
                  alt="CyberInfoSec Logo" 
                  className="logo-back w-32 h-32 object-contain"
                />
              </div>
            </div>
          </div>
          <p className="text-gray-400 text-lg">
            Cybersecurity Community Platform
          </p>
        </div>

        {/* Login Form */}
        <Card className="bg-gray-800 border-gray-700">
          <CardHeader className="text-center">
            <CardTitle className="text-xl text-white">
              {isLogin ? "Sign In" : "Create Account"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="firstName" className="text-gray-300">First Name</Label>
                    <Input
                      id="firstName"
                      type="text"
                      value={formData.firstName}
                      onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                      required={!isLogin}
                      className="bg-gray-700 border-gray-600 text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName" className="text-gray-300">Last Name</Label>
                    <Input
                      id="lastName"
                      type="text"
                      value={formData.lastName}
                      onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                      required={!isLogin}
                      className="bg-gray-700 border-gray-600 text-white"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="text-gray-300">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  required
                  className="bg-gray-700 border-gray-600 text-white"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-gray-300">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    required
                    className="bg-gray-700 border-gray-600 text-white pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </Button>
                </div>
              </div>

              {!isLogin && (
                <div className="space-y-2">
                  <Label className="text-gray-300">Account Type</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <input
                        type="radio"
                        id="user"
                        name="role"
                        value="user"
                        checked={formData.role === 'user'}
                        onChange={(e) => setFormData({...formData, role: e.target.value as 'user' | 'creator'})}
                        className="sr-only"
                      />
                      <Label
                        htmlFor="user"
                        className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 cursor-pointer transition-colors ${
                          formData.role === 'user' 
                            ? 'border-green-400 bg-green-400/10' 
                            : 'border-gray-600 hover:border-gray-500'
                        }`}
                      >
                        <span className="text-sm font-medium text-white">User</span>
                        <span className="text-xs text-gray-400">Browse content</span>
                      </Label>
                    </div>
                    <div>
                      <input
                        type="radio"
                        id="creator"
                        name="role"
                        value="creator"
                        checked={formData.role === 'creator'}
                        onChange={(e) => setFormData({...formData, role: e.target.value as 'user' | 'creator'})}
                        className="sr-only"
                      />
                      <Label
                        htmlFor="creator"
                        className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 cursor-pointer transition-colors ${
                          formData.role === 'creator' 
                            ? 'border-green-400 bg-green-400/10' 
                            : 'border-gray-600 hover:border-gray-500'
                        }`}
                      >
                        <span className="text-sm font-medium text-white">Creator</span>
                        <span className="text-xs text-gray-400">Publish content</span>
                      </Label>
                    </div>
                  </div>
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-green-500 hover:bg-green-600 text-black font-medium"
              >
                {loading 
                  ? "Please wait..." 
                  : isLogin ? "Login with Email/Password" : "Create Account"
                }
              </Button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
                className="text-sm text-gray-400 hover:text-green-400 transition-colors"
              >
                {isLogin 
                  ? "Don't have an account? Sign up" 
                  : "Already have an account? Sign in"
                }
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}