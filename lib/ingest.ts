import { createAdminClient } from "@/lib/supabase/server";
import type { ParsedClient, ParsedPolicy } from "@/lib/parsers/excel";

export type IngestResult = {
  clients: { new: number; updated: number; total: number };
  policies: { new: number; updated: number; total: number; orphaned: number };
  errors: string[];
};

export async function ingestData(
  policies: ParsedPolicy[],
  clients: ParsedClient[]
): Promise<IngestResult> {
  const supabase = createAdminClient();
  const errors: string[] = [];

  // -----------------------------------------------------------------
  // Step A: upsert clients. We dedupe within the upload by application_no
  // (one client row per app no in the master sheet — that's how we modeled it).
  // -----------------------------------------------------------------
  const clientsByApp = new Map<string, ParsedClient>();
  for (const c of clients) clientsByApp.set(c.application_no, c);

  let clientsNew = 0;
  let clientsUpdated = 0;
  // appNo -> client_id, so we can link policies in Step B without re-querying
  const clientIdByAppNo = new Map<string, string>();

  for (const c of clientsByApp.values()) {
    // Match by email or whatsapp — same person across multiple policies = one client row.
    let existing: { id: string } | null = null;
    if (c.email) {
      const { data } = await supabase.from("clients").select("id").eq("email", c.email).maybeSingle();
      existing = data;
    }
    if (!existing && c.whatsapp) {
      const { data } = await supabase
        .from("clients").select("id").eq("whatsapp", c.whatsapp).maybeSingle();
      existing = data;
    }

    if (existing) {
      const { error } = await supabase.from("clients").update({
        name: c.name, email: c.email, whatsapp: c.whatsapp,
        date_of_birth: c.date_of_birth, address: c.address, notes: c.notes,
        updated_at: new Date().toISOString(),
      }).eq("id", existing.id);
      if (error) errors.push(`Update client ${c.name}: ${error.message}`);
      else clientsUpdated++;
      clientIdByAppNo.set(c.application_no, existing.id);
    } else {
      const { data, error } = await supabase.from("clients").insert({
        name: c.name, email: c.email, whatsapp: c.whatsapp,
        date_of_birth: c.date_of_birth, address: c.address, notes: c.notes,
      }).select("id").single();
      if (error) errors.push(`Insert client ${c.name}: ${error.message}`);
      else {
        clientsNew++;
        clientIdByAppNo.set(c.application_no, data.id);
      }
    }
  }

  // -----------------------------------------------------------------
  // Step B: upsert policies. Link to client via the app-no map.
  // If a policy's app_no isn't in the client master, it becomes "orphaned"
  // (still stored, just without a client_id — fix by uploading updated master).
  // -----------------------------------------------------------------
  let policiesNew = 0;
  let policiesUpdated = 0;
  let orphaned = 0;

  for (const p of policies) {
    const clientId = clientIdByAppNo.get(p.application_no) ?? null;
    if (!clientId) orphaned++;

    const { data: existing } = await supabase
      .from("policies").select("id").eq("application_no", p.application_no).maybeSingle();

    const payload = {
      client_id: clientId,
      application_no: p.application_no,
      policy_no: p.policy_no,
      product_type: p.product_type,
      product_sub_type: p.product_sub_type,
      company_name: p.company_name,
      scheme: p.scheme,
      business_type: p.business_type,
      start_date: p.start_date,
      end_date: p.end_date,
      policy_issue_date: p.policy_issue_date,
      sum_insured: p.sum_insured,
      gross_premium: p.gross_premium,
      policy_status: p.policy_status,
      requirements: p.requirements,
      raw_data: p.raw_data,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      const { error } = await supabase.from("policies").update(payload).eq("id", existing.id);
      if (error) errors.push(`Update policy ${p.application_no}: ${error.message}`);
      else policiesUpdated++;
    } else {
      const { error } = await supabase.from("policies").insert(payload);
      if (error) errors.push(`Insert policy ${p.application_no}: ${error.message}`);
      else policiesNew++;
    }
  }

  return {
    clients: { new: clientsNew, updated: clientsUpdated, total: clientsByApp.size },
    policies: { new: policiesNew, updated: policiesUpdated, total: policies.length, orphaned },
    errors,
  };
}