import { createAdminClient } from "@/lib/supabase/server";
import { buildVars, render } from "@/lib/templating";
import type { Channel, Client, Policy, ReminderRule, ReminderType, Template } from "@/lib/types";
import { format } from "date-fns";

// One concrete reminder ready to send (or preview).
export type PlannedReminder = {
  client_id: string;
  client_name: string;
  policy_id: string | null;
  rule_id: string;
  rule_type: ReminderType;
  rule_name: string;
  channel: Channel;
  recipient: string;
  subject: string | null;
  body: string;
  dedup_key: string;
};

// Supabase returns the joined client row nested on the policy.
// We type it explicitly here instead of using `any`.
type PolicyWithClient = Policy & { clients: Client | null };

// Map key: "<type>|<channel>" (e.g. "expiry|email")
type TemplateMap = Map<string, Template>;

export async function planReminders(runDate: Date = new Date()): Promise<PlannedReminder[]> {
  const supabase = createAdminClient();
  const today = format(runDate, "yyyy-MM-dd");

  const [{ data: rules }, { data: templates }] = await Promise.all([
    supabase.from("reminder_rules").select("*").eq("enabled", true),
    supabase.from("templates").select("*"),
  ]);
  if (!rules || !templates) return [];

  const tplMap: TemplateMap = new Map(
    (templates as Template[]).map((t) => [`${t.type}|${t.channel}`, t])
  );

  const { data: sentToday } = await supabase
    .from("send_log")
    .select("dedup_key")
    .gte("sent_at", `${today}T00:00:00Z`);
  const alreadySent = new Set((sentToday ?? []).map((r) => r.dedup_key));

  const planned: PlannedReminder[] = [];

  for (const rule of rules as ReminderRule[]) {
    let rows: PlannedReminder[] = [];
    if (rule.type === "expiry")            rows = await planExpiry(rule, runDate, tplMap);
    else if (rule.type === "issued")       rows = await planIssued(rule, runDate, tplMap);
    else if (rule.type === "requirements") rows = await planRequirements(rule, runDate, tplMap);
    else if (rule.type === "birthday")     rows = await planBirthday(rule, runDate, tplMap);

    for (const r of rows) {
      if (!alreadySent.has(r.dedup_key)) planned.push(r);
    }
  }

  return planned;
}

// EXPIRY: policies whose end_date is exactly `days_before` days away.
async function planExpiry(
  rule: ReminderRule,
  runDate: Date,
  tplMap: TemplateMap
): Promise<PlannedReminder[]> {
  if (rule.days_before === null) return [];
  const supabase = createAdminClient();

  const target = new Date(runDate);
  target.setDate(target.getDate() + rule.days_before);
  const targetIso = format(target, "yyyy-MM-dd");

  const { data: policies } = await supabase
    .from("policies")
    .select("*, clients(*)")
    .eq("end_date", targetIso)
    .eq("policy_status", "Issued");
  if (!policies) return [];

  return expandToChannels(policies as PolicyWithClient[], rule, tplMap, `expiry-${rule.days_before}`);
}

// ISSUED: policies whose policy_issue_date is today.
async function planIssued(
  rule: ReminderRule,
  runDate: Date,
  tplMap: TemplateMap
): Promise<PlannedReminder[]> {
  const supabase = createAdminClient();
  const today = format(runDate, "yyyy-MM-dd");

  const { data: policies } = await supabase
    .from("policies")
    .select("*, clients(*)")
    .eq("policy_issue_date", today)
    .eq("policy_status", "Issued");
  if (!policies) return [];

  return expandToChannels(policies as PolicyWithClient[], rule, tplMap, "issued");
}

// REQUIREMENTS: weekly on Mondays for policies with pending requirements.
async function planRequirements(
  rule: ReminderRule,
  runDate: Date,
  tplMap: TemplateMap
): Promise<PlannedReminder[]> {
  const supabase = createAdminClient();
  if (runDate.getDay() !== 1) return [];

  const { data: policies } = await supabase
    .from("policies")
    .select("*, clients(*)")
    .not("requirements", "is", null)
    .neq("policy_status", "Issued");
  if (!policies) return [];

  const isoWeek = getISOWeek(runDate);
  return expandToChannels(policies as PolicyWithClient[], rule, tplMap, `req-${isoWeek}`);
}

// BIRTHDAY: clients whose DOB month/day matches today.
async function planBirthday(
  rule: ReminderRule,
  runDate: Date,
  tplMap: TemplateMap
): Promise<PlannedReminder[]> {
  const supabase = createAdminClient();
  const mm = String(runDate.getMonth() + 1).padStart(2, "0");
  const dd = String(runDate.getDate()).padStart(2, "0");

  const { data: clients } = await supabase
    .from("clients")
    .select("*")
    .not("date_of_birth", "is", null);
  if (!clients) return [];

  const todays = (clients as Client[]).filter((c) => {
    const d = c.date_of_birth;
    if (!d) return false;
    return d.slice(5, 7) === mm && d.slice(8, 10) === dd;
  });

  const year = runDate.getFullYear();
  const out: PlannedReminder[] = [];
  for (const client of todays) {
    for (const channel of rule.channels) {
      const tpl = tplMap.get(`birthday|${channel}`);
      if (!tpl) continue;
      const recipient = channel === "email" ? client.email : client.whatsapp;
      if (!recipient) continue;

      const vars = buildVars(client, null);
      out.push({
        client_id: client.id,
        client_name: client.name,
        policy_id: null,
        rule_id: rule.id,
        rule_type: "birthday",
        rule_name: rule.name,
        channel,
        recipient,
        subject: tpl.subject ? render(tpl.subject, vars) : null,
        body: render(tpl.body, vars),
        dedup_key: `birthday-${year}-${channel}-${client.id}`,
      });
    }
  }
  return out;
}

// Shared expander: given policies-with-clients and a rule, produce one
// PlannedReminder per (policy, channel) where the recipient exists.
function expandToChannels(
  policies: PolicyWithClient[],
  rule: ReminderRule,
  tplMap: TemplateMap,
  dedupPrefix: string
): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const policy of policies) {
    const client = policy.clients;
    if (!client) continue;

    for (const channel of rule.channels) {
      const tpl = tplMap.get(`${rule.type}|${channel}`);
      if (!tpl) continue;

      const recipient = channel === "email" ? client.email : client.whatsapp;
      if (!recipient) continue;

      const vars = buildVars(client, policy);
      out.push({
        client_id: client.id,
        client_name: client.name,
        policy_id: policy.id,
        rule_id: rule.id,
        rule_type: rule.type,
        rule_name: rule.name,
        channel,
        recipient,
        subject: tpl.subject ? render(tpl.subject, vars) : null,
        body: render(tpl.body, vars),
        dedup_key: `${dedupPrefix}-${channel}-${policy.id}`,
      });
    }
  }
  return out;
}

// ISO week number (e.g. "2026-W21") — for weekly dedup of requirements reminders.
function getISOWeek(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const weekNum =
    1 + Math.round(((date.getTime() - firstThursday.getTime()) / 86400000 - 3 +
    ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}