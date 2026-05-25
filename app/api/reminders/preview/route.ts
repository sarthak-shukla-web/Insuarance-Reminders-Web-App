import { NextRequest, NextResponse } from "next/server";
import { planReminders } from "@/lib/reminders/planner";

export const runtime = "nodejs";

// GET /api/reminders/preview?date=2026-05-25  (date optional, defaults today)
export async function GET(req: NextRequest) {
  try {
    const dateParam = req.nextUrl.searchParams.get("date");
    const runDate = dateParam ? new Date(dateParam) : new Date();
    if (isNaN(runDate.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const planned = await planReminders(runDate);
    return NextResponse.json({
      run_date: runDate.toISOString().slice(0, 10),
      count: planned.length,
      reminders: planned,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}