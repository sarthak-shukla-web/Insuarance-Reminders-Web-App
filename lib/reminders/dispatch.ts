import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/senders/email";
import type { PlannedReminder } from "@/lib/reminders/planner";

export type DispatchSummary = {
  attempted: number;
  sent: number;
  failed: number;
  skipped: number;       // dedup'd out (already in send_log)
  results: Array<{
    dedup_key: string;
    recipient: string;
    channel: string;
    status: "sent" | "failed" | "skipped";
    error?: string;
  }>;
};

// Sleep helper for rate-limiting between sends.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function dispatchReminders(
  reminders: PlannedReminder[]
): Promise<DispatchSummary> {
  const supabase = createAdminClient();
  const summary: DispatchSummary = {
    attempted: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    results: [],
  };

  for (const r of reminders) {
    summary.attempted++;

    // Try to claim the dedup slot first. If insert fails on UNIQUE constraint,
    // someone (or a previous run) already sent this — skip safely.
    // We insert a "queued" placeholder, then update to sent/failed after the send.
    const { error: claimError } = await supabase.from("send_log").insert({
      policy_id: r.policy_id,
      client_id: r.client_id,
      rule_id: r.rule_id,
      channel: r.channel,
      status: "queued",
      dedup_key: r.dedup_key,
    });

    if (claimError) {
      // Most likely the unique constraint on dedup_key. Treat as skip.
      summary.skipped++;
      summary.results.push({
        dedup_key: r.dedup_key,
        recipient: r.recipient,
        channel: r.channel,
        status: "skipped",
        error: "Already sent",
      });
      continue;
    }

    // Actually send. Right now only email is wired; WhatsApp comes in Phase 5.
    let result;
    if (r.channel === "email") {
      result = await sendEmail(r);
    } else {
      result = { success: false, error: "WhatsApp not yet implemented" };
    }

    // Update the placeholder row with the real outcome.
    await supabase.from("send_log").update({
      status: result.success ? "sent" : "failed",
      message_id: result.messageId ?? null,
      error: result.error ?? null,
      sent_at: new Date().toISOString(),
    }).eq("dedup_key", r.dedup_key);

    if (result.success) {
      summary.sent++;
      summary.results.push({
        dedup_key: r.dedup_key,
        recipient: r.recipient,
        channel: r.channel,
        status: "sent",
      });
    } else {
      summary.failed++;
      summary.results.push({
        dedup_key: r.dedup_key,
        recipient: r.recipient,
        channel: r.channel,
        status: "failed",
        error: result.error,
      });
    }

    // Polite pacing — 1s between sends. Stops Resend rate limits and feels less robotic.
    await sleep(1000);
  }

  return summary;
}