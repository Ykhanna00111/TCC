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

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

export async function sendOrganizationInvitationEmail(
  toEmail: string,
  organizationName: string,
  token: string,
): Promise<boolean> {
  try {
    const appUrl = platform.env.publicAppUrl;
    if (!appUrl) throw new Error("PUBLIC_APP_URL is required");

    const baseUrl = new URL(appUrl);
    const localHttpOrigin =
      process.env.NODE_ENV !== "production" &&
      baseUrl.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname);
    if (
      !baseUrl.hostname ||
      baseUrl.username ||
      baseUrl.password ||
      (baseUrl.protocol !== "https:" && !localHttpOrigin)
    ) {
      throw new Error("PUBLIC_APP_URL must be a safe HTTPS origin");
    }

    const invitationUrl = new URL("/organization-invitations/accept", baseUrl);
    invitationUrl.hash = `token=${token}`;
    const { client, fromEmail } = getUncachableResendClient();
    const safeOrganizationName = escapeHtml(organizationName);
    const result = await client.emails.send({
      from: `TheCyberConnect <${fromEmail}>`,
      to: toEmail,
      subject: "Organization invitation",
      text: `You have been invited to join ${organizationName} on TheCyberConnect. Sign in, then open this invitation: ${invitationUrl.toString()}. This link expires in seven days.`,
      html: `<html><body><h2>Organization invitation</h2><p>You have been invited to join ${safeOrganizationName} on TheCyberConnect.</p><p><a href="${escapeHtml(invitationUrl.toString())}">Review invitation</a></p><p>This link expires in seven days. If you did not expect this invitation, you can ignore this message.</p></body></html>`,
    });

    if (result.error) {
      console.error("Resend rejected organization invitation", {
        errorName: result.error.name,
      });
      return false;
    }
    return true;
  } catch (error) {
    console.error("Failed to send organization invitation", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return false;
  }
}
