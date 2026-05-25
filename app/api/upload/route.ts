import { NextRequest, NextResponse } from "next/server";
import { parseTransactionReport, parseClientMaster } from "@/lib/parsers/excel";
import { ingestData } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs"; // xlsx needs Node, not Edge
export const maxDuration = 60;   // upload + ingest can take a bit

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const transactionsFile = form.get("transactions") as File | null;
    const clientsFile = form.get("clients") as File | null;

    if (!transactionsFile && !clientsFile) {
      return NextResponse.json(
        { error: "Upload at least one file" },
        { status: 400 }
      );
    }

    const policies = transactionsFile
      ? parseTransactionReport(await transactionsFile.arrayBuffer())
      : [];
    const clients = clientsFile
      ? parseClientMaster(await clientsFile.arrayBuffer())
      : [];

    const result = await ingestData(policies, clients);

    // Audit log
    const supabase = createAdminClient();
    if (transactionsFile) {
      await supabase.from("upload_batches").insert({
        filename: transactionsFile.name,
        file_type: "transactions",
        rows_processed: result.policies.total,
        rows_new: result.policies.new,
        rows_updated: result.policies.updated,
        errors: result.errors.length ? result.errors : null,
      });
    }
    if (clientsFile) {
      await supabase.from("upload_batches").insert({
        filename: clientsFile.name,
        file_type: "clients",
        rows_processed: result.clients.total,
        rows_new: result.clients.new,
        rows_updated: result.clients.updated,
        errors: result.errors.length ? result.errors : null,
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}