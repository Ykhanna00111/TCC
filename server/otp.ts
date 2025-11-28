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
  
  hasPendingOTP(email: string): boolean {
    const record = this.otpRecords.get(email.toLowerCase());
    if (!record) return false;
    return new Date() <= record.expiresAt;
  }
  
  storeOTP(email: string, otp: string, userData: OTPRecord['userData']): { success: boolean; error?: string } {
    const existingRecord = this.otpRecords.get(email.toLowerCase());
    
    if (existingRecord && new Date() <= existingRecord.expiresAt) {
      return { 
        success: false, 
        error: "A verification code was already sent to this email. Please wait for it to expire or use the resend option." 
      };
    }
    
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);
    
    this.otpRecords.set(email.toLowerCase(), {
      otp,
      email: email.toLowerCase(),
      expiresAt,
      userData
    });
    
    console.log(`OTP stored for ${email}, expires at ${expiresAt.toISOString()}`);
    return { success: true };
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
  
  resendOTP(email: string): string | null {
    const existingRecord = this.otpRecords.get(email.toLowerCase());
    
    if (!existingRecord) {
      return null;
    }
    
    const newOtp = this.generateOTP();
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);
    
    this.otpRecords.set(email.toLowerCase(), {
      ...existingRecord,
      otp: newOtp,
      expiresAt
    });
    
    console.log(`OTP regenerated for ${email}, expires at ${expiresAt.toISOString()}`);
    
    return newOtp;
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
