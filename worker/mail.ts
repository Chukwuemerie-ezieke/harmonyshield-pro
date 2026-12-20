import type { Env } from "./env";

/**
 * Transactional email via the Cloudflare Email Service `send_email` binding.
 * Mail is only sent from the domain onboarded for Email Sending (EMAIL_FROM).
 * When the binding or sender is not configured, sending is skipped and the
 * caller carries on: we never fall back to a third-party mail provider.
 */
export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendMail(env: Env, mail: OutgoingMail): Promise<boolean> {
  if (!env.EMAIL || !env.EMAIL_FROM) {
    console.warn("[mail] EMAIL binding or EMAIL_FROM not configured; email not sent");
    return false;
  }
  try {
    await env.EMAIL.send({
      from: { email: env.EMAIL_FROM, name: "HavonaShield" },
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}),
    });
    return true;
  } catch (err) {
    // Log the error code only, never the recipient or the message body.
    const code = err instanceof Error && "code" in err ? String((err as { code: unknown }).code) : "unknown";
    console.error(`[mail] send failed (${code})`);
    return false;
  }
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

export function passwordResetMail(to: string, name: string, link: string, minutes: number): OutgoingMail {
  const text = [
    `Hello ${name},`,
    "",
    "Someone asked to reset the password for your HavonaShield account.",
    `Use this link within ${minutes} minutes to choose a new password:`,
    link,
    "",
    "If you did not ask for this, you can ignore this email. Your password will not change.",
    "",
    "HavonaShield, by Harmony Digital Consults Ltd",
  ].join("\n");
  const html = `<p>Hello ${escapeHtml(name)},</p>
<p>Someone asked to reset the password for your HavonaShield account.</p>
<p>Use this link within ${minutes} minutes to choose a new password:</p>
<p><a href="${escapeHtml(link)}">Choose a new password</a></p>
<p>If you did not ask for this, you can ignore this email. Your password will not change.</p>
<p>HavonaShield, by Harmony Digital Consults Ltd</p>`;
  return { to, subject: "Reset your HavonaShield password", text, html };
}
