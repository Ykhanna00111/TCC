import { Resend } from 'resend';
import { platform } from "./platform";

// This function handles getting credentials from both Replit Connectors 
// and standard environment variables (for platforms like Render)
async function getCredentials() {
  // 1. Check for standard environment variables first (ideal for Render/manual setup)
  if (platform.env.resendApiKey) {
    return {
      apiKey: platform.env.resendApiKey,
      fromEmail: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev'
    };
  }

  // 2. Fallback to Replit Connectors
  const hostname = platform.replit.connectorsHostname;
  const xReplitToken = platform.replit.identity 
    ? 'repl ' + platform.replit.identity 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken || !hostname) {
    throw new Error('Resend credentials not found. Please set RESEND_API_KEY environment variable.');
  }

  const connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || !connectionSettings.settings.api_key) {
    throw new Error('Resend connector not configured');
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
    const { client } = await getUncachableResendClient();
    
    await client.emails.send({
      from: 'TheCyberConnect <noreply@thecyberconnect.xyz>',
      to: toEmail,
      subject: 'Your OTP Code',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; background-color: #0a0a0a;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="min-width: 320px;">
            <tr>
              <td align="center" style="padding: 20px;">
                <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="max-width: 600px; width: 100%; background-color: #1a1a2e; border-radius: 10px;">
                  <tr>
                    <td style="padding: 40px 30px; text-align: center;">
                      <h1 style="color: #00ff41; margin: 0; font-size: 28px; font-family: Arial, sans-serif; white-space: nowrap; display: inline-block;">TheCyberConnect</h1>
                      <p style="color: #888888; margin: 5px 0 0 0; font-size: 14px; font-family: Arial, sans-serif; white-space: nowrap;">Cybersecurity Community Platform</p>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 0 30px 30px 30px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #16213e; border-radius: 8px; border: 1px solid #00ff41;">
                        <tr>
                          <td style="padding: 30px;">
                            <h2 style="color: #ffffff; margin: 0 0 15px 0; font-size: 20px; font-family: Arial, sans-serif; white-space: nowrap;">Email Verification</h2>
                            <p style="color: #cccccc; margin: 0 0 25px 0; font-size: 14px; line-height: 1.6; font-family: Arial, sans-serif;">Use the following verification code to complete your registration:</p>
                            <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                              <tr>
                                <td align="center" style="background-color: #0f3460; border-radius: 8px; padding: 20px;">
                                  <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #00ff41; font-family: Arial, sans-serif; white-space: nowrap;">${otp}</span>
                                </td>
                              </tr>
                            </table>
                            <p style="color: #ff6b6b; margin: 25px 0 0 0; font-size: 14px; font-family: Arial, sans-serif;">This code expires in 3 minutes. Do not share it with anyone.</p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 0 30px 30px 30px; text-align: center; border-top: 1px solid #333333;">
                      <p style="color: #666666; margin: 20px 0 0 0; font-size: 12px; font-family: Arial, sans-serif;">If you didn't request this code, please ignore this email.</p>
                      <p style="color: #666666; margin: 10px 0 0 0; font-size: 12px; font-family: Arial, sans-serif; white-space: nowrap;">&copy; ${new Date().getFullYear()} TheCyberConnect. All rights reserved.</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `
    });
    
    return true;
  } catch (error) {
    console.error('Failed to send OTP email:', error);
    return false;
  }
}
