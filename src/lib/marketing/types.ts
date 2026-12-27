// What the marketing service sends (docs/api.md, "Marketing").

export type Stage = "new" | "contacted" | "qualified" | "site_visit" | "quoted" | "won" | "lost";
export type Source =
  | "facebook" | "instagram" | "youtube" | "google" | "website" | "whatsapp"
  | "referral" | "walk_in" | "portal" | "import" | "manual";
export type Provider = "meta" | "google" | "whatsapp" | "sarvam" | "pictures" | "voice" | "youtube";
export type CallStatus = "queued" | "dialing" | "connected" | "no_answer" | "busy" | "failed" | "cancelled";
export type Outcome = "site_visit" | "interested" | "call_back" | "not_interested" | "wrong_number" | "do_not_call";
export type Channel = "whatsapp" | "ad" | "post" | "video" | "email" | "sms" | "call";

export interface SourceRow {
  source: Source;
  spend: number;
  leads: number;
  good: number;
  won: number;
  won_value: number;
}

export interface Overview {
  from: string;
  to: string;
  spend: number;
  spend_before: number;
  leads: number;
  ad_leads: number;
  leads_before: number;
  ad_leads_before: number;
  won: number;
  won_value: number;
  open_value: number;
  answer_minutes: number | null;
  calls: number;
  talks: number;
  stages: Partial<Record<Stage, number>>;
  days: { day: string; spend: number; leads: number }[];
  sources: SourceRow[];
  writer: boolean;
  now: {
    sample: boolean;
    empty: boolean;
    connected: Provider[];
    currency: string | null;
    waiting: number;
    overdue: number;
    unread: number;
    refused: number;
    visits: { id: string; name: string; at: string; owner: string | null }[];
    broken: { provider: Provider; error: string }[];
    costly: { id: string; name: string; spend: number; leads: number }[];
  };
}

export interface Advice {
  summary: string;
  steps: { title: string; why: string }[];
}

export interface Campaign {
  id: string;
  source: "meta" | "google";
  name: string;
  active: boolean;
  objective: string | null;
  synced_at: string;
  platforms: Source[];
  split: { platform: Source; spend: number; impressions: number; clicks: number; views: number; leads: number }[];
  /** Leads of this campaign in our own list, and how far they came. */
  filed: number;
  good: number;
  won: number;
  trend: number[];
}

export interface Lead {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  requirement: string | null;
  budget: number | null;
  source: Source;
  campaign: string | null;
  answers: Record<string, unknown>;
  stage: Stage;
  lost_reason: string | null;
  deal_value: number | null;
  owner: string | null;
  language: string;
  enquired_at: string;
  created_at: string;
  consent: boolean;
  do_not_contact: boolean;
  follow_up_at: string | null;
  follow_up_note: string | null;
  site_visit_at: string | null;
  first_contact_at: string | null;
  last_contact_at: string | null;
  last_reply_at: string | null;
  project_id: string | null;
  sample: boolean;
  unread: boolean;
  last_call: { id: string; status: CallStatus; outcome: Outcome | null; due_at: string } | null;
  score: number;
  why: string[];
}

export interface Call {
  id: string;
  lead_id: string;
  purpose: string;
  status: CallStatus;
  try_no: number;
  due_at: string;
  started_at: string | null;
  ended_at: string | null;
  interaction_id: string | null;
  seconds: number | null;
  summary: string | null;
  outcome: Outcome | null;
  details: { concerns?: string[]; to_do?: string[] };
  reason: string | null;
  automatic: boolean;
  created_at: string;
  /** In lists. */
  name?: string;
  phone?: string | null;
  requirement?: string | null;
  /** Of a single call. */
  transcript?: { who: "agent" | "customer"; text: string }[];
}

export interface Message {
  id: string;
  incoming: boolean;
  text: string;
  status: "queued" | "sending" | "sent" | "delivered" | "read" | "failed" | "received";
  error: string | null;
  actor: string | null;
  template_id: string | null;
  created_at: string;
}

export interface LeadDetail extends Lead {
  activities: { id: string; kind: string; text: string; actor: string | null; created_at: string }[];
  calls: Call[];
  messages: Message[];
  /** Why nobody may be contacted automatically, or null. */
  blocked: string | null;
  /** Free WhatsApp text is allowed. */
  window_open: boolean;
}

export interface NewLead {
  name: string;
  phone?: string;
  email?: string;
  city?: string;
  requirement?: string;
  budget?: number | null;
  source?: string;
  consent?: boolean;
}

export type LeadChange = Partial<
  Pick<
    Lead,
    | "name" | "phone" | "email" | "city" | "requirement" | "budget" | "deal_value" | "owner" | "language" | "consent"
    | "do_not_contact" | "follow_up_at" | "follow_up_note" | "site_visit_at" | "project_id" | "stage" | "lost_reason"
  >
>;

export interface Chat {
  id: string;
  name: string;
  phone: string | null;
  stage: Stage;
  last_reply_at: string | null;
  text: string;
  incoming: boolean;
  status: Message["status"];
  at: string;
  unread: number;
}

export interface Template {
  id: string;
  channel: Channel;
  moment: string;
  title: string;
  name: string | null;
  language: string;
  category: "MARKETING" | "UTILITY" | null;
  subject: string | null;
  body: string;
  footer: string | null;
  buttons: string[];
  status: string;
  reason: string | null;
  starter: string | null;
}

export type TemplateDraft = Pick<Template, "channel" | "moment" | "title" | "language" | "body" | "buttons"> & {
  id?: string;
  name?: string;
  category?: string;
  subject?: string;
  footer?: string;
};

export interface TemplateList {
  templates: Template[];
  fields: { name: string; example: string }[];
}

export interface Broadcast {
  id: string;
  name: string;
  template: string | null;
  created_by: string | null;
  created_at: string;
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  answered: number;
  skipped: number;
}

export interface Left {
  why: string;
  count: number;
}

export interface MarketingSettings {
  company: string;
  agent_name: string;
  company_phone: string;
  website: string;
  address: string;
  services: string;
  cities: string;
  price_note: string;
  language: string;
  team: { name: string; phone: string }[];
  /** For the designs of the studio. */
  logo: string | null;
  brand_color: string;
  brand_accent: string;
  rera: string;
  share_leads: boolean;
  calls_declared: boolean;
  auto_call: boolean;
  call_after_minutes: number;
  call_from: string;
  call_to: string;
  call_days: number[];
  call_tries: number;
  retry_hours: number;
  calls_at_once: number;
  enquiry_days: number;
  auto_welcome: boolean;
  welcome_template: string | null;
  auto_missed: boolean;
  missed_template: string | null;
  auto_visit: boolean;
  visit_template: string | null;
  auto_sequence: boolean;
  sequence: { after_days: number; template: string | null }[];
}

export interface Account {
  config: Record<string, string | boolean | Choices | undefined> & { choose?: Choices };
  status: "pending" | "connected" | "error";
  error: string | null;
  synced_at: string | null;
}

export interface Choices {
  accounts?: { id: string; name: string }[];
  pages?: { id: string; name: string }[];
  numbers?: { id: string; name: string }[];
  customers?: string[];
}

export interface Connections {
  accounts: Partial<Record<Provider, Account>>;
  /** The API has an https address the internet can reach. */
  public: boolean;
  google_back: string;
  /** Only for admins. */
  addresses?: { website: string; google: string; google_key: string; meta: string; meta_word: string };
}

export interface AssistantGuide {
  first: string;
  instructions: string;
  variables: string[];
  results: string[];
}
