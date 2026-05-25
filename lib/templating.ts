import type { Client, Policy } from "@/lib/types";
import { format, parseISO } from "date-fns";

// All the variables a template can reference. Keep this list as the single
// source of truth — if you add a placeholder to a template, add it here too.
export type TemplateVars = {
  client_name: string;
  application_no: string;
  policy_no: string;
  product_type: string;
  product_sub_type: string;
  company_name: string;
  start_date: string;
  end_date: string;
  sum_insured: string;
  gross_premium: string;
  requirements: string;
};

// Build the variable bag from a (client, policy) pair.
// Missing fields become empty strings, not "undefined" or "null" in messages.
export function buildVars(client: Client, policy: Policy | null): TemplateVars {
  return {
    client_name: client.name ?? "",
    application_no: policy?.application_no ?? "",
    policy_no: policy?.policy_no ?? "",
    product_type: policy?.product_type ?? "",
    product_sub_type: policy?.product_sub_type ?? "",
    company_name: policy?.company_name ?? "",
    start_date: formatDate(policy?.start_date),
    end_date: formatDate(policy?.end_date),
    sum_insured: formatINR(policy?.sum_insured),
    gross_premium: formatINR(policy?.gross_premium),
    requirements: policy?.requirements ?? "",
  };
}

// Simple {{key}} substitution. We don't use a real template engine because
// templates come from the DB (user-editable) — keeping it dumb is safer.
export function render(template: string, vars: TemplateVars): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key as keyof TemplateVars];
    return val ?? "";
  });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return format(parseISO(iso), "dd MMM yyyy"); // "07 May 2027"
  } catch {
    return iso;
  }
}

function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return new Intl.NumberFormat("en-IN").format(value); // "10,00,000"
}