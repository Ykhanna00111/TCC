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
    <div className="min-h-screen bg-black text-gray-100 flex items-center justify-center px-4 relative overflow-hidden">
      <style>{`
        /* Advanced cybersecurity background */
        body {
          overflow: hidden;
        }
        
        .cyber-bg {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: 
            radial-gradient(circle at 20% 50%, rgba(120, 119, 198, 0.3) 0%, transparent 50%),
            radial-gradient(circle at 80% 20%, rgba(255, 255, 255, 0.1) 0%, transparent 50%),
            radial-gradient(circle at 40% 80%, rgba(120, 119, 198, 0.2) 0%, transparent 50%),
            linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 25%, #16213e 50%, #0f3460 75%, #0a0a0a 100%);
        }
        
        .matrix-rain {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          overflow: hidden;
        }
        
        .matrix-column {
          position: absolute;
          top: -100%;
          width: 20px;
          color: #00ff41;
          font-family: 'Courier New', monospace;
          font-size: 14px;
          line-height: 1.2;
          animation: matrix-fall linear infinite;
          text-shadow: 0 0 5px #00ff41;
          opacity: 0.7;
        }
        
        .matrix-column:nth-child(1) { left: 5%; animation-duration: 8s; animation-delay: 0s; }
        .matrix-column:nth-child(2) { left: 15%; animation-duration: 12s; animation-delay: 2s; }
        .matrix-column:nth-child(3) { left: 25%; animation-duration: 10s; animation-delay: 4s; }
        .matrix-column:nth-child(4) { left: 35%; animation-duration: 9s; animation-delay: 1s; }
        .matrix-column:nth-child(5) { left: 45%; animation-duration: 11s; animation-delay: 3s; }
        .matrix-column:nth-child(6) { left: 55%; animation-duration: 13s; animation-delay: 5s; }
        .matrix-column:nth-child(7) { left: 65%; animation-duration: 8s; animation-delay: 2.5s; }
        .matrix-column:nth-child(8) { left: 75%; animation-duration: 14s; animation-delay: 1.5s; }
        .matrix-column:nth-child(9) { left: 85%; animation-duration: 9s; animation-delay: 4.5s; }
        .matrix-column:nth-child(10) { left: 95%; animation-duration: 10s; animation-delay: 0.5s; }
        
        .circuit-lines {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background-image: 
            linear-gradient(90deg, transparent 0%, rgba(0, 255, 65, 0.1) 50%, transparent 100%),
            linear-gradient(0deg, transparent 0%, rgba(0, 255, 65, 0.1) 50%, transparent 100%);
          background-size: 200px 200px, 300px 300px;
          animation: circuit-pulse 8s ease-in-out infinite;
        }
        
        .scanner-line {
          position: absolute;
          width: 100%;
          height: 2px;
          background: linear-gradient(90deg, transparent 0%, #00ff41 50%, transparent 100%);
          box-shadow: 0 0 20px #00ff41;
          animation: scanner-sweep 6s ease-in-out infinite;
        }
        
        .hexagon-pattern {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background-image: 
            radial-gradient(circle at 50% 50%, rgba(0, 255, 65, 0.1) 2px, transparent 2px);
          background-size: 60px 60px;
          animation: hexagon-drift 20s linear infinite;
          opacity: 0.3;
        }
        
        .cyber-glitch {
          position: absolute;
          top: 20%;
          right: 10%;
          width: 300px;
          height: 200px;
          background: linear-gradient(45deg, rgba(0, 255, 65, 0.1), rgba(0, 255, 255, 0.1));
          filter: blur(1px);
          animation: glitch-effect 3s ease-in-out infinite;
          border-radius: 10px;
        }
        
        .energy-orb {
          position: absolute;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(0, 255, 65, 0.8) 0%, rgba(0, 255, 65, 0.4) 30%, rgba(0, 255, 255, 0.2) 60%, transparent 100%);
          animation: energy-pulse 4s ease-in-out infinite;
          filter: blur(2px);
        }
        
        .energy-orb-1 {
          width: 120px;
          height: 120px;
          top: 15%;
          left: 10%;
          animation-delay: 0s;
        }
        
        .energy-orb-2 {
          width: 80px;
          height: 80px;
          bottom: 25%;
          right: 20%;
          animation-delay: 2s;
        }
        
        .energy-orb-3 {
          width: 60px;
          height: 60px;
          top: 60%;
          left: 80%;
          animation-delay: 1s;
        }
        
        @keyframes matrix-fall {
          0% {
            transform: translateY(-100vh);
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            transform: translateY(100vh);
            opacity: 0;
          }
        }
        
        @keyframes circuit-pulse {
          0%, 100% {
            opacity: 0.3;
            transform: scale(1);
          }
          50% {
            opacity: 0.8;
            transform: scale(1.05);
          }
        }
        
        @keyframes scanner-sweep {
          0% {
            top: -2px;
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            top: 100%;
            opacity: 0;
          }
        }
        
        @keyframes hexagon-drift {
          0% {
            transform: translateX(0) translateY(0);
          }
          100% {
            transform: translateX(-60px) translateY(-60px);
          }
        }
        
        @keyframes glitch-effect {
          0%, 100% {
            transform: translateX(0) skew(0deg);
            opacity: 0.7;
          }
          20% {
            transform: translateX(-5px) skew(2deg);
            opacity: 0.9;
          }
          40% {
            transform: translateX(5px) skew(-1deg);
            opacity: 0.6;
          }
          60% {
            transform: translateX(-2px) skew(1deg);
            opacity: 0.8;
          }
          80% {
            transform: translateX(3px) skew(-0.5deg);
            opacity: 0.7;
          }
        }
        
        @keyframes energy-pulse {
          0%, 100% {
            transform: scale(1);
            opacity: 0.6;
            filter: blur(2px);
          }
          50% {
            transform: scale(1.3);
            opacity: 0.9;
            filter: blur(1px);
          }
        }
        
        /* Enhanced form styling */
        .cyber-form {
          background: rgba(0, 0, 0, 0.85);
          backdrop-filter: blur(20px);
          border: 2px solid;
          border-image: linear-gradient(45deg, #00ff41, #00ffff, #00ff41) 1;
          box-shadow: 
            0 0 50px rgba(0, 255, 65, 0.3),
            inset 0 1px 0 rgba(255, 255, 255, 0.1),
            0 0 100px rgba(0, 255, 255, 0.1);
          position: relative;
          overflow: hidden;
        }
        
        .cyber-form::before {
          content: '';
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(0, 255, 65, 0.1), transparent);
          animation: form-scan 3s linear infinite;
        }
        
        @keyframes form-scan {
          0% {
            left: -100%;
          }
          100% {
            left: 100%;
          }
        }
        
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
      
      {/* Advanced Cybersecurity Background */}
      <div className="cyber-bg"></div>
      
      {/* Matrix Rain Effect */}
      <div className="matrix-rain">
        <div className="matrix-column">01100001<br/>11010110<br/>00110101<br/>10101010<br/>01011001<br/>11001100<br/>00101101<br/>10110011<br/>01001010<br/>11100001</div>
        <div className="matrix-column">10011010<br/>01100011<br/>11010101<br/>00101110<br/>10110001<br/>01011100<br/>11001010<br/>00110111<br/>10101001<br/>01110010</div>
        <div className="matrix-column">01110100<br/>10010101<br/>00101011<br/>11000110<br/>01011010<br/>10100011<br/>00111001<br/>11010100<br/>01001110<br/>10110101</div>
        <div className="matrix-column">11001001<br/>00110110<br/>10101100<br/>01010011<br/>11100001<br/>00101010<br/>10011101<br/>01110010<br/>10100110<br/>00011011</div>
        <div className="matrix-column">00101110<br/>11010001<br/>01001101<br/>10110010<br/>00110100<br/>11001011<br/>01010110<br/>10101001<br/>00111010<br/>11100100</div>
        <div className="matrix-column">10110011<br/>01001010<br/>11000101<br/>00101101<br/>10010110<br/>01110001<br/>10101100<br/>00110010<br/>11001001<br/>01011010</div>
        <div className="matrix-column">01100010<br/>10011001<br/>00101011<br/>11010100<br/>01001110<br/>10110101<br/>00110001<br/>11001010<br/>01010011<br/>10100110</div>
        <div className="matrix-column">11010101<br/>00100110<br/>10001011<br/>01110010<br/>11001001<br/>00101101<br/>10110100<br/>01001010<br/>11000011<br/>00110110</div>
        <div className="matrix-column">00111001<br/>11010010<br/>01001101<br/>10100110<br/>00110011<br/>11001100<br/>01010001<br/>10110010<br/>00101110<br/>11000101</div>
        <div className="matrix-column">10101001<br/>01001110<br/>11010011<br/>00110101<br/>10100010<br/>01110110<br/>11001001<br/>00101011<br/>10010100<br/>01110001</div>
      </div>
      
      {/* Circuit Pattern */}
      <div className="circuit-lines"></div>
      
      {/* Scanning Line */}
      <div className="scanner-line"></div>
      
      {/* Hexagon Pattern */}
      <div className="hexagon-pattern"></div>
      
      {/* Glitch Effect */}
      <div className="cyber-glitch"></div>
      
      {/* Energy Orbs */}
      <div className="energy-orb energy-orb-1"></div>
      <div className="energy-orb energy-orb-2"></div>
      <div className="energy-orb energy-orb-3"></div>
      
      <div className="w-full max-w-md space-y-8 relative z-10">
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
        <Card className="cyber-form">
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