import { NextRequest, NextResponse } from "next/server";
import { planReminders } from "@/lib/reminders/planner";
import { dispatchReminders } from "@/lib/reminders/dispatch";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const dateParam: string | undefined = body.date;
    const dedupKeys: string[] | undefined = body.dedup_keys;
    const channels: string[] | undefined = body.channels; // optional filter

    const runDate = dateParam ? new Date(dateParam) : new Date();
    if (isNaN(runDate.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    // Plan first, then optionally filter.
    let planned = await planReminders(runDate);

    if (dedupKeys && dedupKeys.length > 0) {
      const keys = new Set(dedupKeys);
      planned = planned.filter((r) => keys.has(r.dedup_key));
    }
    if (channels && channels.length > 0) {
      const set = new Set(channels);
      planned = planned.filter((r) => set.has(r.channel));
    }

    const summary = await dispatchReminders(planned);
    return NextResponse.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}