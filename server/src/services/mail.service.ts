import nodemailer from "nodemailer";
import AppError from "../utils/AppError.js";

export async function sendWorkspaceInvitationEmail(
  recipient: string,
  workspaceName: string,
  inviteUrl: string,
) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD || !MAIL_FROM) {
    throw new AppError("Email invitations are not configured on this server", 503);
  }

  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });
  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character] ?? character);
  const safeWorkspaceName = escapeHtml(workspaceName);
  const safeInviteUrl = escapeHtml(inviteUrl);

  try {
    await transport.sendMail({
      from: MAIL_FROM,
      to: recipient,
      subject: `Join ${workspaceName} on SyncBoard`,
      text: `You have been invited to join ${workspaceName} on SyncBoard. Accept the invitation here: ${inviteUrl}`,
      html: `<p>You have been invited to join <strong>${safeWorkspaceName}</strong> on SyncBoard.</p><p><a href="${safeInviteUrl}">Accept invitation</a></p><p>This link expires in 7 days.</p>`,
    });
  } catch (error) {
    console.error("Workspace invitation email delivery failed", error);
    throw new AppError("Could not deliver the invitation email", 502);
  } finally {
    transport.close();
  }
}
