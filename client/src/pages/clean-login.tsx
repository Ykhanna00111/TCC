import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
    import { Shield, Eye, EyeOff, Mail, ArrowLeft, Timer } from "lucide-react";
    import { useToast } from "@/hooks/use-toast";
    import { queryClient } from "@/lib/queryClient";
    import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763860006583.png";
    
    type SignupStep = 'form' | 'otp';

export default function CleanLogin() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [signupStep, setSignupStep] = useState<SignupStep>('form');
  const [otpValue, setOtpValue] = useState('');
  const [countdown, setCountdown] = useState(180);
  const [canResend, setCanResend] = useState(false);
  
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    password: '',
    firstName: '',
    lastName: '',
    role: 'user' as 'user' | 'creator'
  });
  
  const [passwordValidation, setPasswordValidation] = useState({
    length: false,
    lowercase: false,
    uppercase: false,
    number: false,
    special: false,
    complexity: false
  });

  const { toast } = useToast();

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (signupStep === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [signupStep, countdown]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const validatePassword = (password: string) => {
    const hasLowercase = /[a-z]/.test(password);
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecial = /[^a-zA-Z0-9]/.test(password);
    const hasLength = password.length >= 8;
    const complexity = [hasLowercase, hasUppercase, hasNumber, hasSpecial].filter(Boolean).length >= 3;
    
    setPasswordValidation({
      length: hasLength,
      lowercase: hasLowercase,
      uppercase: hasUppercase,
      number: hasNumber,
      special: hasSpecial,
      complexity
    });
    
    return hasLength && complexity && password.length <= 128;
  };

  const handlePasswordChange = (password: string) => {
    setFormData({...formData, password});
    if (!isLogin) {
      validatePassword(password);
    }
  };

  const handleSendOTP = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: "Verification Code Sent",
          description: `We've sent a 6-digit code to ${formData.email}`,
        });
        setSignupStep('otp');
        setCountdown(180);
        setCanResend(false);
        setOtpValue('');
      } else {
        if (data.errors && Array.isArray(data.errors)) {
          toast({
            title: "Validation Error",
            description: data.errors.join(', '),
            variant: "destructive"
          });
        } else {
          toast({
            title: "Error",
            description: data.message || "Failed to send verification code",
            variant: "destructive"
          });
        }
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

  const handleVerifyOTP = async () => {
    if (otpValue.length !== 6) {
      toast({
        title: "Invalid Code",
        description: "Please enter the 6-digit verification code",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email, otp: otpValue })
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: "Account Created Successfully",
          description: "Please login with your credentials.",
        });
        
        // Reset form and switch to login mode
        setSignupStep('form');
        setOtpValue('');
        setFormData({
          firstName: '',
          lastName: '',
          username: '',
          email: '',
          password: '',
          role: 'user'
        });
        setIsLogin(true);
      } else {
        toast({
          title: "Verification Failed",
          description: data.message || "Invalid or expired code",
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

  const handleResendOTP = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: "New Code Sent",
          description: "Check your email for the new verification code",
        });
        setCountdown(180);
        setCanResend(false);
        setOtpValue('');
      } else {
        toast({
          title: "Error",
          description: data.message || "Failed to resend code",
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          emailOrUsername: formData.email || formData.username, 
          password: formData.password 
        })
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: "Login Successful",
          description: `Welcome to TheCyberConnect!`,
        });
        
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        
        setTimeout(() => {
          window.location.href = data.redirectTo || '/dashboard';
        }, 500);
      } else {
        toast({
          title: "Error",
          description: data.message || "Invalid credentials",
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isLogin) {
      await handleLogin(e);
    } else {
      await handleSendOTP();
    }
  };

  const handleBackToForm = () => {
    setSignupStep('form');
    setOtpValue('');
    setCountdown(180);
    setCanResend(false);
  };

  const handleSwitchMode = () => {
    setIsLogin(!isLogin);
    setSignupStep('form');
    setOtpValue('');
    setFormData({
      email: '',
      username: '',
      password: '',
      firstName: '',
      lastName: '',
      role: 'user'
    });
  };

  return (
    <div className="min-h-screen bg-black text-gray-100 flex items-center justify-center px-4 py-8 relative overflow-y-auto">
      <style>{`
        body {
          overflow-x: hidden;
        }
        
        .cyber-bg {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: #000000 url('https://images.unsplash.com/photo-1550751827-4bd374c3f58b?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&h=1080') center/cover no-repeat;
        }
        
        .cyber-bg::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.7);
          z-index: 1;
        }
        
        .scanner-line {
          position: absolute;
          width: 100%;
          height: 3px;
          background: linear-gradient(90deg, transparent 0%, #00ff41 50%, transparent 100%);
          box-shadow: 0 0 30px #00ff41, 0 0 50px #00ff41;
          animation: scanner-sweep 6s ease-in-out infinite;
          z-index: 4;
        }
        
        @keyframes scanner-sweep {
          0% { top: -2px; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
        
        .cyber-tagline {
          text-align: center;
          margin-top: 0.25rem;
        }
        
        .cyber-tagline h2 {
          text-shadow: 0 0 20px rgba(34, 197, 94, 0.5);
          animation: glow-pulse 3s ease-in-out infinite;
        }
        
        @keyframes glow-pulse {
          0%, 100% { text-shadow: 0 0 20px rgba(34, 197, 94, 0.5); }
          50% { text-shadow: 0 0 30px rgba(34, 197, 94, 0.8), 0 0 40px rgba(0, 255, 255, 0.3); }
        }
        
        .cyber-form {
          background: rgba(0, 0, 0, 0.85);
          backdrop-filter: blur(20px);
          border: 2px solid;
          border-image: linear-gradient(45deg, #00ff41, #00ffff, #00ff41) 1;
          box-shadow: 0 0 50px rgba(0, 255, 65, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 0 100px rgba(0, 255, 255, 0.1);
          position: relative;
          overflow: hidden;
          z-index: 10;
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
          0% { left: -100%; }
          100% { left: 100%; }
        }
        
        .logo-container {
          perspective: none;
          display: inline-block;
        }
        
        .logo-flip {
          animation: logoFlip 4s linear infinite;
          transform-style: preserve-3d;
          position: relative;
          display: block;
        }
        
        .logo-front, .logo-back {
          position: absolute;
          top: 0;
          left: 0;
          backface-visibility: hidden;
          width: 100%;
          height: 100%;
        }
        
        .logo-back {
          transform: rotateY(180deg);
        }
        
        @keyframes logoFlip {
          0% { transform: rotateY(0deg); }
          100% { transform: rotateY(360deg); }
        }

        .otp-input {
          font-family: monospace;
          letter-spacing: 0.5em;
          text-align: center;
          font-size: 1.5rem;
        }
      `}</style>
      
      <div className="cyber-bg"></div>
      <div className="scanner-line"></div>
      
      <div className="w-full max-w-md space-y-2 relative z-20 mx-4 sm:mx-8 my-2">
        <div className="text-center space-y-1">
          <div className="flex items-center justify-center">
            <div className="logo-container">
              <div className="logo-flip w-[140px] h-[140px] sm:w-[160px] sm:h-[160px]">
                <img 
                  src={logoPath} 
                  alt="TheCyberConnect Logo" 
                  className="logo-front w-[140px] h-[140px] sm:w-[160px] sm:h-[160px] object-contain"
                />
                <img 
                  src={logoPath} 
                  alt="TheCyberConnect Logo" 
                  className="logo-back w-[140px] h-[140px] sm:w-[160px] sm:h-[160px] object-contain"
                />
              </div>
            </div>
          </div>
          <div className="cyber-tagline">
            <h2 className="text-xs sm:text-sm font-bold bg-gradient-to-r from-green-400 via-cyan-400 to-green-300 bg-clip-text text-transparent whitespace-nowrap">
              UNIFIED CYBERSECURITY PLATFORM
            </h2>
          </div>
        </div>

        <Card className="cyber-form">
          <CardHeader className="text-center py-3">
            <CardTitle className="text-lg text-white">
              {isLogin ? "Sign In" : (signupStep === 'otp' ? "Verify Email" : "Create Account")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-4">
            {!isLogin && signupStep === 'otp' ? (
              <div className="space-y-4">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleBackToForm}
                  className="text-gray-400 hover:text-white -ml-2"
                  data-testid="button-back-to-form"
                >
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>

                <div className="text-center space-y-2">
                  <div className="flex justify-center">
                    <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center">
                      <Mail className="h-8 w-8 text-green-400" />
                    </div>
                  </div>
                  <p className="text-gray-300 text-sm">
                    We've sent a verification code to
                  </p>
                  <p className="text-green-400 font-medium">{formData.email}</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="otp" className="text-gray-300 text-sm">Enter 6-digit code</Label>
                  <Input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={otpValue}
                    onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="otp-input bg-gray-700 border-gray-600 text-white h-14"
                    data-testid="input-otp"
                  />
                </div>

                <div className="flex items-center justify-center gap-2 text-sm">
                  <Timer className="h-4 w-4 text-gray-400" />
                  {countdown > 0 ? (
                    <span className="text-gray-400">
                      Code expires in <span className="text-green-400 font-mono">{formatTime(countdown)}</span>
                    </span>
                  ) : (
                    <span className="text-red-400">Code expired</span>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={handleVerifyOTP}
                  disabled={loading || otpValue.length !== 6}
                  className="w-full bg-green-500 hover:bg-green-600 text-black font-medium"
                  data-testid="button-verify-otp"
                >
                  {loading ? "Verifying..." : "Verify & Create Account"}
                </Button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleResendOTP}
                    disabled={!canResend || loading}
                    className={`text-sm transition-colors ${
                      canResend ? 'text-green-400 hover:text-green-300' : 'text-gray-500 cursor-not-allowed'
                    }`}
                    data-testid="button-resend-otp"
                  >
                    {canResend ? "Resend verification code" : "Resend code when timer expires"}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                {!isLogin && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="firstName" className="text-gray-300 text-sm">First Name</Label>
                      <Input
                        id="firstName"
                        type="text"
                        value={formData.firstName}
                        onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                        required={!isLogin}
                        className="bg-gray-700 border-gray-600 text-white"
                        data-testid="input-firstName"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="lastName" className="text-gray-300 text-sm">Last Name</Label>
                      <Input
                        id="lastName"
                        type="text"
                        value={formData.lastName}
                        onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                        required={!isLogin}
                        className="bg-gray-700 border-gray-600 text-white"
                        data-testid="input-lastName"
                      />
                    </div>
                  </div>
                )}

                {!isLogin && (
                  <div className="space-y-1">
                    <Label htmlFor="username" className="text-gray-300 text-sm">Username</Label>
                    <Input
                      id="username"
                      type="text"
                      value={formData.username}
                      onChange={(e) => setFormData({...formData, username: e.target.value})}
                      required={!isLogin}
                      placeholder="Choose a unique username"
                      className="bg-gray-700 border-gray-600 text-white"
                      data-testid="input-username"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="email" className="text-gray-300 text-sm">
                    {isLogin ? "Email or Username" : "Email"}
                  </Label>
                  <Input
                    id="email"
                    type={isLogin ? "text" : "email"}
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    required
                    placeholder={isLogin ? "Enter email or username" : "Enter your email"}
                    className="bg-gray-700 border-gray-600 text-white"
                    data-testid="input-email"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="password" className="text-gray-300 text-sm">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      required
                      minLength={8}
                      maxLength={128}
                      className="bg-gray-700 border-gray-600 text-white pr-10"
                      data-testid="input-password"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                      data-testid="button-toggle-password"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-gray-400" />
                      ) : (
                        <Eye className="h-4 w-4 text-gray-400" />
                      )}
                    </Button>
                  </div>
                  {!isLogin && formData.password && (
                    <div className="mt-2 space-y-1 text-xs">
                      <div className="text-gray-300 font-medium">Password Requirements:</div>
                      <div className={`flex items-center gap-2 ${passwordValidation.length ? 'text-green-400' : 'text-gray-500'}`}>
                        <span className="w-2 h-2 rounded-full bg-current"></span>
                        At least 8 characters
                      </div>
                      <div className={`flex items-center gap-2 ${passwordValidation.complexity ? 'text-green-400' : 'text-gray-500'}`}>
                        <span className="w-2 h-2 rounded-full bg-current"></span>
                        At least 3 of: uppercase, lowercase, number, special character
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        <div className={`flex items-center gap-1 text-xs ${passwordValidation.lowercase ? 'text-green-400' : 'text-gray-500'}`}>
                          ✓ Lowercase
                        </div>
                        <div className={`flex items-center gap-1 text-xs ${passwordValidation.uppercase ? 'text-green-400' : 'text-gray-500'}`}>
                          ✓ Uppercase
                        </div>
                        <div className={`flex items-center gap-1 text-xs ${passwordValidation.number ? 'text-green-400' : 'text-gray-500'}`}>
                          ✓ Number
                        </div>
                        <div className={`flex items-center gap-1 text-xs ${passwordValidation.special ? 'text-green-400' : 'text-gray-500'}`}>
                          ✓ Special
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {!isLogin && (
                  <div className="space-y-1">
                    <Label className="text-gray-300 text-sm">Account Type</Label>
                    <div className="grid grid-cols-2 gap-3">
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
                          className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-2 cursor-pointer transition-colors ${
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
                          className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-2 cursor-pointer transition-colors ${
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
                  data-testid="button-submit"
                >
                  {loading 
                    ? "Please wait..." 
                    : isLogin ? "Login with Email/Password" : "Continue with Email Verification"
                  }
                </Button>
              </form>
            )}

            {(isLogin || signupStep === 'form') && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={handleSwitchMode}
                  className="text-sm text-gray-400 hover:text-green-400 transition-colors"
                  data-testid="button-switch-mode"
                >
                  {isLogin 
                    ? "Don't have an account? Sign up" 
                    : "Already have an account? Sign in"
                  }
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
