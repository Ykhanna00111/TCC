import { Resend } from "resend";
import { platform } from "./platform";

// Handles credentials for both Render (env vars)
// and Replit (Connectors)
async function getCredentials() {
  // Preferred path: Render / manual env vars
  if (platform.env.resendApiKey) {
    return {
      apiKey: platform.env.resendApiKey,
      fromEmail:
        process.env.RESEND_FROM_EMAIL || "noreply@thecyberconnect.xyz",
    };
  }

  // Replit Connectors fallback
  const hostname = platform.replit.connectorsHostname;
  const xReplitToken = platform.replit.identity
    ? "repl " + platform.replit.identity
    : process.env.WEB_REPL_RENEWAL
    ? "depl " + process.env.WEB_REPL_RENEWAL
    : null;

  if (!xReplitToken || !hostname) {
    throw new Error(
      "Resend credentials not found. Please set RESEND_API_KEY."
    );
  }

  const connectionSettings = await fetch(
    `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=resend`,
    {
      headers: {
        Accept: "application/json",
        "X_REPLIT_TOKEN": xReplitToken,
      },
    }
  )
    .then((res) => res.json())
    .then((data) => data.items?.[0]);

  if (!connectionSettings?.settings?.api_key) {
    throw new Error("Resend connector not configured");
  }

  return {
    apiKey: connectionSettings.settings.api_key,
    fromEmail: connectionSettings.settings.from_email,
  };
}

export async function getUncachableResendClient() {
  const { apiKey, fromEmail } = await getCredentials();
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
    const { client, fromEmail } = await getUncachableResendClient();

    // 🔍 TEMPORARY LOG — remove after verification
    console.log("OTP sender being used:", fromEmail);

    await client.emails.send({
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

    return true;
  } catch (error) {
    console.error("Failed to send OTP email:", error);
    return false;
  }
}
