// Mirror of database tables. Keep in sync with schema.sql.
export type Client = {
  id: string;
  name: string;
  email: string | null;
  whatsapp: string | null;
  date_of_birth: string | null; // ISO date string
  address: string | null;
  notes: string | null;
};

export type Policy = {
  id: string;
  client_id: string | null;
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
  raw_data: Record<string, unknown> | null;
};

export type ReminderType = "expiry" | "issued" | "requirements" | "birthday";
export type Channel = "email" | "whatsapp";

export type Template = {
  id: string;
  type: ReminderType;
  channel: Channel;
  subject: string | null;
  body: string;
};

export type ReminderRule = {
  id: string;
  type: ReminderType;
  name: string;
  days_before: number | null;
  channels: Channel[];
  template_id: string | null;
  enabled: boolean;
};