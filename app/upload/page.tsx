"use client";

import { useState } from "react";
import Link from "next/link";

type UploadResult = {
  clients: { new: number; updated: number; total: number };
  policies: { new: number; updated: number; total: number; orphaned: number };
  errors: string[];
};

export default function UploadPage() {
  const [transactions, setTransactions] = useState<File | null>(null);
  const [clients, setClients] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload() {
    if (!transactions && !clients) {
      setError("Please select at least one file");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);

    const fd = new FormData();
    if (transactions) fd.append("transactions", transactions);
    if (clients) fd.append("clients", clients);

    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) setError(data.error ?? "Upload failed");
    else setResult(data);
  }

  return (
    <main className="min-h-screen p-8 md:p-12 bg-[#ebe4d6] text-[#2d3a2a]">
      <div className="max-w-3xl mx-auto">
        <Link href="/" className="text-[#6b5d4f] text-sm hover:underline">
          ← Back
        </Link>
        <h1 className="text-4xl font-serif mt-4 mb-2">Upload Data</h1>
        <p className="text-[#6b5d4f] mb-8">
          Upload the Insurance Transaction Report and/or the Client Master sheet.
          Files are merged on <code className="bg-white px-1 rounded">Application No</code>.
        </p>

        <div className="space-y-6 bg-white p-6 rounded-lg border border-[#6b5d4f]/20">
          <FileField
            label="Insurance Transaction Report"
            hint="The GI report from your software (.xlsx)"
            file={transactions}
            onChange={setTransactions}
          />
          <FileField
            label="Client Master Sheet"
            hint="The filled-in template with emails, WhatsApp numbers, DOBs"
            file={clients}
            onChange={setClients}
          />

          <button
            onClick={handleUpload}
            disabled={loading || (!transactions && !clients)}
            className="w-full bg-[#2d3a2a] text-[#ebe4d6] py-3 rounded font-medium disabled:opacity-40"
          >
            {loading ? "Uploading…" : "Upload & Process"}
          </button>
        </div>

        {error && (
          <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded text-red-800">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-6 bg-white p-6 rounded-lg border border-[#6b5d4f]/20">
            <h2 className="text-xl font-serif mb-4">Results</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Stat label="New clients" value={result.clients.new} />
              <Stat label="Updated clients" value={result.clients.updated} />
              <Stat label="New policies" value={result.policies.new} />
              <Stat label="Updated policies" value={result.policies.updated} />
              {result.policies.orphaned > 0 && (
                <Stat
                  label="Orphaned policies"
                  value={result.policies.orphaned}
                  hint="No matching client — upload the master sheet"
                  warn
                />
              )}
            </div>
            {result.errors.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-red-700 text-sm">
                  {result.errors.length} error(s) — click to expand
                </summary>
                <ul className="mt-2 text-xs text-red-700 font-mono space-y-1">
                  {result.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

// Small helper components kept in the same file since they're not reused.
function FileField({
  label, hint, file, onChange,
}: {
  label: string; hint: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  return (
    <div>
      <label className="block font-medium mb-1">{label}</label>
      <p className="text-xs text-[#6b5d4f] mb-2">{hint}</p>
      <input
        type="file"
        accept=".xlsx,.xls"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-[#2d3a2a] file:text-[#ebe4d6] file:cursor-pointer"
      />
      {file && <p className="mt-1 text-xs text-[#6b5d4f]">Selected: {file.name}</p>}
    </div>
  );
}

function Stat({
  label, value, hint, warn,
}: {
  label: string; value: number; hint?: string; warn?: boolean;
}) {
  return (
    <div className={`p-3 rounded ${warn ? "bg-yellow-50" : "bg-[#ebe4d6]"}`}>
      <div className="text-2xl font-serif">{value}</div>
      <div className="text-xs text-[#6b5d4f]">{label}</div>
      {hint && <div className="text-xs text-[#6b5d4f] italic mt-1">{hint}</div>}
    </div>
  );
}