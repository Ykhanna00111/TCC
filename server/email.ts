import { Resend } from "resend";
import { platform } from "./platform";

function getCredentials() {
  if (!platform.env.resendApiKey) {
    throw new Error("RESEND_API_KEY is required to send verification email");
  }
  return {
    apiKey: platform.env.resendApiKey,
    fromEmail: process.env.RESEND_FROM_EMAIL || "noreply@thecyberconnect.xyz",
  };
}

export function getUncachableResendClient() {
  const { apiKey, fromEmail } = getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail,
  };
}

export async function sendOTPEmail(
  toEmail: string,
  otp: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = getUncachableResendClient();

    const result = await client.emails.send({
      from: `TheCyberConnect <${fromEmail}>`,
      to: toEmail,
      subject: "Your OTP Code",
      html: `
        <html>
          <body>
            <h2>Email Verification</h2>
            <p>Your OTP is:</p>
            <p style="font-size:24px;font-weight:bold">${otp}</p>
            <p>This code expires in 3 minutes.</p>
          </body>
        </html>
      `,
    });

    if (result.error) {
      console.error("Resend rejected verification email", {
        errorName: result.error.name,
      });
      return false;
    }

    return true;
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error("Failed to send OTP email", { errorName });
    return false;
  }
}
