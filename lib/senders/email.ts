import { Resend } from "resend";
import type { PlannedReminder } from "@/lib/reminders/planner";

const resend = new Resend(process.env.RESEND_API_KEY);

export type SendResult = {
  success: boolean;
  messageId?: string;
  error?: string;
};

// Convert plain-text body (what's stored in templates) to a basic HTML email.
// We preserve line breaks and add a tiny bit of styling — nothing fancy.
function bodyToHtml(body: string): string {
  const escaped = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const withBreaks = escaped.replace(/\n/g, "<br>");
  return `<div style="font-family: -apple-system, Segoe UI, sans-serif; font-size: 15px; line-height: 1.6; color: #2d3a2a; max-width: 600px;">${withBreaks}</div>`;
}

export async function sendEmail(reminder: PlannedReminder): Promise<SendResult> {
  if (reminder.channel !== "email") {
    return { success: false, error: "Not an email reminder" };
  }
  if (!reminder.recipient || !reminder.subject) {
    return { success: false, error: "Missing recipient or subject" };
  }

  const fromName = process.env.RESEND_FROM_NAME ?? "Insurance Reminders";
  const fromEmail = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

  try {
    const { data, error } = await resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to: reminder.recipient,
      subject: reminder.subject,
      html: bodyToHtml(reminder.body),
      text: reminder.body, // plain-text fallback for email clients that prefer it
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, messageId: data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return { success: false, error: message };
  }
}