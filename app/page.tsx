import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = createAdminClient();
  const [clients, policies] = await Promise.all([
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("policies").select("*", { count: "exact", head: true }),
  ]);

  return (
    <main className="min-h-screen p-8 md:p-12 bg-[#ebe4d6] text-[#2d3a2a]">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-5xl font-serif mb-2">Insurance Reminders</h1>
        <p className="text-[#6b5d4f] mb-12">
          Automated renewal, issuance and birthday reminders for your clients.
        </p>

        <div className="grid grid-cols-2 gap-4 mb-8">
          <div className="bg-white p-6 rounded-lg border border-[#6b5d4f]/20">
            <div className="text-4xl font-serif">{clients.count ?? 0}</div>
            <div className="text-sm text-[#6b5d4f]">Clients</div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-[#6b5d4f]/20">
            <div className="text-4xl font-serif">{policies.count ?? 0}</div>
            <div className="text-sm text-[#6b5d4f]">Policies</div>
          </div>
        </div>

        <div className="grid gap-3">
          <Link
            href="/upload"
            className="block bg-[#2d3a2a] text-[#ebe4d6] px-6 py-4 rounded-lg hover:opacity-90"
          >
            <div className="font-medium">Upload data →</div>
            <div className="text-sm opacity-70">Transaction report + client master</div>
          </Link>
          <Link
            href="/reminders"
            className="block bg-white text-[#2d3a2a] border border-[#6b5d4f]/20 px-6 py-4 rounded-lg hover:bg-[#ebe4d6]/40"
          >
            <div className="font-medium">Reminders queue →</div>
            <div className="text-sm text-[#6b5d4f]">Preview what would be sent today</div>
          </Link>
        </div>
      </div>
    </main>
  );
}