interface OTPRecord {
  otp: string;
  email: string;
  expiresAt: Date;
  userData: {
    email: string;
    username: string;
    password: string;
    firstName: string;
    lastName: string;
    role: string;
  };
}

class OTPStorage {
  private otpRecords: Map<string, OTPRecord> = new Map();
  
  generateOTP(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }
  
  storeOTP(email: string, otp: string, userData: OTPRecord['userData']): void {
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);
    
    this.otpRecords.set(email.toLowerCase(), {
      otp,
      email: email.toLowerCase(),
      expiresAt,
      userData
    });
    
    console.log(`OTP stored for ${email}, expires at ${expiresAt.toISOString()}`);
  }
  
  verifyOTP(email: string, otp: string): { valid: boolean; userData?: OTPRecord['userData']; error?: string } {
    const record = this.otpRecords.get(email.toLowerCase());
    
    if (!record) {
      return { valid: false, error: 'No OTP found for this email. Please request a new code.' };
    }
    
    if (new Date() > record.expiresAt) {
      this.otpRecords.delete(email.toLowerCase());
      return { valid: false, error: 'OTP has expired. Please request a new code.' };
    }
    
    if (record.otp !== otp) {
      return { valid: false, error: 'Invalid OTP. Please check and try again.' };
    }
    
    const userData = record.userData;
    this.otpRecords.delete(email.toLowerCase());
    
    return { valid: true, userData };
  }
  
  removeOTP(email: string): void {
    this.otpRecords.delete(email.toLowerCase());
  }
  
  cleanupExpired(): void {
    const now = new Date();
    for (const [email, record] of this.otpRecords.entries()) {
      if (now > record.expiresAt) {
        this.otpRecords.delete(email);
      }
    }
  }
}

export const otpStorage = new OTPStorage();

setInterval(() => {
  otpStorage.cleanupExpired();
}, 60000);
