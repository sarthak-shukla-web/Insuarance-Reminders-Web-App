"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";

type Planned = {
  client_id: string;
  client_name: string;
  policy_id: string | null;
  rule_id: string;
  rule_type: string;
  rule_name: string;
  channel: "email" | "whatsapp";
  recipient: string;
  subject: string | null;
  body: string;
  dedup_key: string;
};

type DispatchSummary = {
  attempted: number;
  sent: number;
  failed: number;
  skipped: number;
  results: Array<{
    dedup_key: string;
    recipient: string;
    channel: string;
    status: "sent" | "failed" | "skipped";
    error?: string;
  }>;
};

export default function RemindersPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [reminders, setReminders] = useState<Planned[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [summary, setSummary] = useState<DispatchSummary | null>(null);

  const load = useCallback(async (forDate: string) => {
    setLoading(true);
    setSummary(null);
    setSelected(new Set());
    const res = await fetch(`/api/reminders/preview?date=${forDate}`);
    const data = await res.json();
    setReminders(data.reminders ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(date);
  }, [date, load]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === reminders.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(reminders.map((r) => r.dedup_key)));
    }
  }

  async function sendSelected(emailOnly: boolean) {
    if (selected.size === 0) return;
    const ok = confirm(
      `Send ${selected.size} reminder${selected.size === 1 ? "" : "s"}?${
        emailOnly ? " (Email only — WhatsApp will be queued for Phase 5.)" : ""
      }`
    );
    if (!ok) return;

    setSending(true);
    const res = await fetch("/api/reminders/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        dedup_keys: Array.from(selected),
        channels: emailOnly ? ["email"] : undefined,
      }),
    });
    const data = await res.json();
    setSending(false);
    setSummary(data);
    load(date);
  }

  const byType = reminders.reduce<Record<string, Planned[]>>((acc, r) => {
    (acc[r.rule_type] ||= []).push(r);
    return acc;
  }, {});

  return (
    <main className="min-h-screen p-8 md:p-12 bg-[#ebe4d6] text-[#2d3a2a]">
      <div className="max-w-4xl mx-auto">
        <Link href="/" className="text-[#6b5d4f] text-sm hover:underline">← Back</Link>
        <h1 className="text-4xl font-serif mt-4 mb-2">Reminders Queue</h1>
        <p className="text-[#6b5d4f] mb-6">
          Preview and send reminders for a given date. Email goes out via Resend; WhatsApp arrives in Phase 5.
        </p>

        <div className="flex flex-wrap gap-3 items-end mb-6 bg-white p-4 rounded-lg border border-[#6b5d4f]/20">
          <div>
            <label className="block text-xs text-[#6b5d4f] mb-1">Simulate run date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="border border-[#6b5d4f]/30 rounded px-3 py-2"
            />
          </div>
          {loading && <span className="text-sm text-[#6b5d4f]">Loading…</span>}
          <div className="text-sm text-[#6b5d4f]">
            {reminders.length} planned · {selected.size} selected
          </div>
          <div className="ml-auto flex gap-2">
            <button
              onClick={toggleAll}
              disabled={reminders.length === 0}
              className="text-sm px-3 py-2 border border-[#6b5d4f]/30 rounded hover:bg-[#ebe4d6]/60 disabled:opacity-40"
            >
              {selected.size === reminders.length ? "Deselect all" : "Select all"}
            </button>
            <button
              onClick={() => sendSelected(true)}
              disabled={selected.size === 0 || sending}
              className="text-sm px-4 py-2 bg-[#2d3a2a] text-[#ebe4d6] rounded font-medium disabled:opacity-40"
            >
              {sending ? "Sending…" : `Send selected (email)`}
            </button>
          </div>
        </div>

        {summary && (
          <div className="mb-6 bg-white p-4 rounded-lg border border-[#6b5d4f]/20">
            <h2 className="font-serif text-lg mb-2">Last send result</h2>
            <div className="flex gap-4 text-sm mb-3">
              <span className="px-2 py-1 bg-green-100 text-green-800 rounded">Sent: {summary.sent}</span>
              <span className="px-2 py-1 bg-red-100 text-red-800 rounded">Failed: {summary.failed}</span>
              <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded">Skipped: {summary.skipped}</span>
            </div>
            {summary.results.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm text-[#6b5d4f]">Details ({summary.results.length})</summary>
                <ul className="mt-2 text-xs font-mono space-y-1">
                  {summary.results.map((r) => (
                    <li key={r.dedup_key} className={
                      r.status === "sent" ? "text-green-700" :
                      r.status === "failed" ? "text-red-700" : "text-yellow-700"
                    }>
                      [{r.status}] {r.channel} → {r.recipient}
                      {r.error && ` — ${r.error}`}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {reminders.length === 0 && !loading && (
          <div className="bg-white p-8 rounded-lg border border-[#6b5d4f]/20 text-center text-[#6b5d4f]">
            No reminders would fire on this date.
            <div className="text-xs mt-2 italic">
              Try a date matching a policy&apos;s end_date minus 30/15/7/1 days,
              a policy_issue_date, or a client&apos;s birthday.
            </div>
          </div>
        )}

        {Object.entries(byType).map(([type, group]) => (
          <section key={type} className="mb-6">
            <h2 className="text-xl font-serif mb-2 capitalize">{type} ({group.length})</h2>
            <div className="space-y-2">
              {group.map((r) => {
                const isOpen = expanded === r.dedup_key;
                const isSelected = selected.has(r.dedup_key);
                return (
                  <div key={r.dedup_key}
                    className={`bg-white rounded-lg border overflow-hidden ${
                      isSelected ? "border-[#2d3a2a]" : "border-[#6b5d4f]/20"
                    }`}>
                    <div className="w-full px-4 py-3 flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggle(r.dedup_key)}
                        className="w-4 h-4 accent-[#2d3a2a] cursor-pointer"
                      />
                      <button
                        onClick={() => setExpanded(isOpen ? null : r.dedup_key)}
                        className="flex-1 flex items-center gap-3 text-left"
                      >
                        <span className={`text-xs px-2 py-1 rounded ${
                          r.channel === "email" ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800"
                        }`}>{r.channel}</span>
                        <span className="font-medium">{r.client_name}</span>
                        <span className="text-sm text-[#6b5d4f]">→ {r.recipient}</span>
                        <span className="ml-auto text-xs text-[#6b5d4f]">{r.rule_name}</span>
                      </button>
                    </div>
                    {isOpen && (
                      <div className="px-4 py-3 border-t border-[#6b5d4f]/10 bg-[#ebe4d6]/30">
                        {r.subject && (
                          <div className="mb-2 text-sm">
                            <span className="text-[#6b5d4f]">Subject: </span>
                            <span className="font-medium">{r.subject}</span>
                          </div>
                        )}
                        <pre className="whitespace-pre-wrap font-sans text-sm text-[#2d3a2a]">{r.body}</pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}