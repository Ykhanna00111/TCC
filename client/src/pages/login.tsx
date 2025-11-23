import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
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
          description: `Welcome to TheCyberConnect!`,
        });
        
        // Redirect after short delay
        setTimeout(() => {
          window.location.href = data.redirectTo;
        }, 1000);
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
    <div className="min-h-screen cyber-dark cyber-text flex items-center justify-center px-4">
      <div className="w-full max-w-md space-y-6">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center space-x-2">
            <Shield className="cyber-green text-3xl" />
            <span className="text-2xl font-bold matrix-glow">TheCyberConnect</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold cyber-text">
              {isLogin ? "Welcome Back" : "Create Account"}
            </h1>
            <p className="cyber-muted">
              {isLogin ? "Sign in to your account" : "Join the cybersecurity community"}
            </p>
          </div>
        </div>

        {/* Login/Register Form */}
        <Card className="cyber-secondary cyber-border">
          <CardHeader className="space-y-1">
            <CardTitle className="cyber-text">
              {isLogin ? "Sign In" : "Sign Up"}
            </CardTitle>
            <CardDescription className="cyber-muted">
              {isLogin 
                ? "Enter your credentials to access your account"
                : "Create an account to get started"
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="firstName" className="cyber-text">First Name</Label>
                    <Input
                      id="firstName"
                      type="text"
                      value={formData.firstName}
                      onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                      required={!isLogin}
                      className="cyber-secondary cyber-border cyber-text"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName" className="cyber-text">Last Name</Label>
                    <Input
                      id="lastName"
                      type="text"
                      value={formData.lastName}
                      onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                      required={!isLogin}
                      className="cyber-secondary cyber-border cyber-text"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="cyber-text">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  required
                  className="cyber-secondary cyber-border cyber-text"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="cyber-text">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    required
                    className="cyber-secondary cyber-border cyber-text pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 cyber-muted" />
                    ) : (
                      <Eye className="h-4 w-4 cyber-muted" />
                    )}
                  </Button>
                </div>
              </div>

              {!isLogin && (
                <div className="space-y-2">
                  <Label className="cyber-text">Account Type</Label>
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
                        <span className="text-sm font-medium cyber-text">User</span>
                        <span className="text-xs cyber-muted">Browse content</span>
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
                        <span className="text-sm font-medium cyber-text">Creator</span>
                        <span className="text-xs cyber-muted">Publish content</span>
                      </Label>
                    </div>
                  </div>
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full cyber-green-bg text-black hover:bg-opacity-80"
              >
                {loading 
                  ? "Please wait..." 
                  : isLogin ? "Sign In" : "Create Account"
                }
              </Button>
            </form>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
                className="text-sm cyber-muted hover:text-green-400 transition-colors"
              >
                {isLogin 
                  ? "Don't have an account? Sign up" 
                  : "Already have an account? Sign in"
                }
              </button>
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => window.location.href = '/'}
                className="text-sm cyber-muted hover:text-green-400 transition-colors"
              >
                ← Back to Homepage
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}