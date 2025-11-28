import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw new Error('Resend not connected');
  }
  return {
    apiKey: connectionSettings.settings.api_key, 
    fromEmail: connectionSettings.settings.from_email
  };
}

export async function getUncachableResendClient() {
  const { apiKey, fromEmail } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}

export async function sendOTPEmail(toEmail: string, otp: string): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    const result = await client.emails.send({
      from: fromEmail || 'TheCyberConnect <noreply@thecyberconnect.com>',
      to: toEmail,
      subject: 'Your Verification Code - TheCyberConnect',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #1a1a2e; padding: 40px; border-radius: 10px;">
          <div style="text-align: center; margin-bottom: 30px;">
            <h1 style="color: #00ff41; margin: 0; font-size: 28px;">TheCyberConnect</h1>
            <p style="color: #888; margin-top: 5px;">Cybersecurity Community Platform</p>
          </div>
          
          <div style="background-color: #16213e; padding: 30px; border-radius: 8px; border: 1px solid #00ff41;">
            <h2 style="color: #ffffff; margin-top: 0;">Email Verification</h2>
            <p style="color: #cccccc; line-height: 1.6;">
              Use the following verification code to complete your registration:
            </p>
            
            <div style="background-color: #0f3460; padding: 20px; border-radius: 8px; text-align: center; margin: 25px 0;">
              <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #00ff41;">${otp}</span>
            </div>
            
            <p style="color: #ff6b6b; font-size: 14px; margin-bottom: 0;">
              ⚠️ This code expires in 3 minutes. Do not share it with anyone.
            </p>
          </div>
          
          <div style="text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #333;">
            <p style="color: #666; font-size: 12px; margin: 0;">
              If you didn't request this code, please ignore this email.
            </p>
            <p style="color: #666; font-size: 12px; margin-top: 10px;">
              © ${new Date().getFullYear()} TheCyberConnect. All rights reserved.
            </p>
          </div>
        </div>
      `
    });
    
    console.log('OTP email sent successfully:', result);
    return true;
  } catch (error) {
    console.error('Failed to send OTP email:', error);
    return false;
  }
}
