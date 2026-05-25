import * as XLSX from "xlsx";
import {
  normalizeDate,
  normalizePhone,
  normalizeString,
  normalizeNumber,
  normalizeEmail,
} from "@/lib/normalize";

// Shape we'll insert into the `policies` table (minus FK and timestamps).
export type ParsedPolicy = {
  application_no: string;
  policy_no: string | null;
  product_type: string | null;
  product_sub_type: string | null;
  company_name: string | null;
  scheme: string | null;
  business_type: string | null;
  start_date: string | null;
  end_date: string | null;
  policy_issue_date: string | null;
  sum_insured: number | null;
  gross_premium: number | null;
  policy_status: string | null;
  requirements: string | null;
  // Used to link to a client. Not stored on policies table directly.
  proposer_name: string | null;
  raw_data: Record<string, unknown>;
};

// Shape we'll insert into the `clients` table.
export type ParsedClient = {
  application_no: string; // used only for join, not stored
  name: string;
  email: string | null;
  whatsapp: string | null;
  date_of_birth: string | null;
  address: string | null;
  notes: string | null;
};

// Parse the Insurance Transaction Report (the GI report).
// Column names come straight from the sample file you uploaded.
export function parseTransactionReport(buffer: ArrayBuffer): ParsedPolicy[] {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

  const policies: ParsedPolicy[] = [];
  for (const row of rows) {
    const appNo = normalizeString(row["Application No"]);
    if (!appNo) continue; // skip rows without the join key

    policies.push({
      application_no: appNo,
      policy_no: normalizeString(row["Policy No"]),
      product_type: normalizeString(row["Product Type"]),
      product_sub_type: normalizeString(row["Product Sub Type"]),
      company_name: normalizeString(row["Company Name"]),
      scheme: normalizeString(row["Scheme"]),
      business_type: normalizeString(row["Business Type"]),
      start_date: normalizeDate(row["Start Date"]),
      end_date: normalizeDate(row["End Date"]),
      policy_issue_date: normalizeDate(row["Policy Issue Date"]),
      sum_insured: normalizeNumber(row["Sum Insured"]),
      gross_premium: normalizeNumber(row["Gross Premium"]),
      policy_status: normalizeString(row["Policy Status"]),
      requirements: normalizeString(row["Requirements"]),
      proposer_name: normalizeString(row["Proposer Name"]) ?? normalizeString(row["Client"]),
      raw_data: row, // keep the full row for audit
    });
  }
  return policies;
}

// Parse the Client Master template we generated.
export function parseClientMaster(buffer: ArrayBuffer): ParsedClient[] {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  // Look specifically for the "Client Master" sheet, fall back to first.
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("client")) ?? wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

  const clients: ParsedClient[] = [];
  for (const row of rows) {
    const appNo = normalizeString(row["Application No"]);
    const name = normalizeString(row["Client Name"]);
    if (!appNo || !name) continue; // both required

    clients.push({
      application_no: appNo,
      name,
      email: normalizeEmail(row["Email"]),
      whatsapp: normalizePhone(row["WhatsApp Number"]),
      date_of_birth: normalizeDate(row["Date Of Birth"]),
      address: normalizeString(row["Address"]),
      notes: normalizeString(row["Notes"]),
    });
  }
  return clients;
}