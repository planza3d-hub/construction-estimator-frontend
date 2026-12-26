// Names, colours and small rules shared by the marketing pages.
import type { CallStatus, Channel, Lead, Outcome, Source, Stage } from "./types";
import { formatIndian } from "@/lib/format";

export const STAGES: { id: Stage; label: string; hint: string }[] = [
  { id: "new", label: "New", hint: "Nobody has spoken to them yet" },
  { id: "contacted", label: "Contacted", hint: "Called or written to" },
  { id: "qualified", label: "Interested", hint: "They want to go on" },
  { id: "site_visit", label: "Site visit", hint: "A visit is fixed or done" },
  { id: "quoted", label: "Quotation", hint: "They have our price" },
  { id: "won", label: "Won", hint: "The order is ours" },
  { id: "lost", label: "Lost", hint: "Will not become an order" },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)?.label ?? s;

export const SOURCE: Record<Source, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  google: "Google",
  website: "Website",
  whatsapp: "WhatsApp",
  referral: "Referral",
  walk_in: "Walk-in",
  portal: "Property portal",
  import: "Imported list",
  manual: "Added by hand",
};
/** One colour for one ad platform, everywhere; all other sources are grey. */
export const sourceColor = (s: Source): string =>
  ({ facebook: "var(--series-1)", instagram: "var(--series-2)", youtube: "var(--series-3)", google: "var(--series-4)" })[s as string] ??
  "var(--chart-axis)";

export const OUTCOME: Record<Outcome, { label: string; variant: "success" | "info" | "warning" | "neutral" | "danger" }> = {
  site_visit: { label: "Wants a site visit", variant: "success" },
  interested: { label: "Interested", variant: "success" },
  call_back: { label: "Call again", variant: "info" },
  not_interested: { label: "Not interested", variant: "neutral" },
  wrong_number: { label: "Wrong number", variant: "neutral" },
  do_not_call: { label: "Do not call", variant: "danger" },
};
export const CALL: Record<CallStatus, { label: string; variant: "success" | "info" | "warning" | "neutral" | "danger" }> = {
  queued: { label: "Waiting", variant: "info" },
  dialing: { label: "On the phone", variant: "warning" },
  connected: { label: "Talked", variant: "success" },
  no_answer: { label: "No answer", variant: "neutral" },
  busy: { label: "Busy", variant: "neutral" },
  failed: { label: "Not possible", variant: "danger" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};
export const PURPOSES = [
  { value: "enquiry", label: "New enquiry: find out what they need" },
  { value: "follow_up", label: "Follow-up: ask if they still plan it" },
  { value: "site_visit", label: "Confirm the site visit" },
];

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: "whatsapp", label: "WhatsApp" },
  { id: "ad", label: "Ads" },
  { id: "post", label: "Posts" },
  { id: "video", label: "Reels and videos" },
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
  { id: "call", label: "Call scripts" },
];
export const MOMENTS: Record<string, string> = {
  welcome: "New enquiry",
  missed_call: "Missed call",
  follow_up: "Follow-up",
  site_visit: "Site visit",
  quotation: "Quotation",
  offer: "Offer",
  festival: "Festival",
  progress: "During the work",
  payment: "Payment",
  review: "After the work",
  other: "Other",
};

export const LANGUAGES = [
  { code: "hi", name: "Hindi" }, { code: "en", name: "English" }, { code: "kn", name: "Kannada" }, { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" }, { code: "ml", name: "Malayalam" }, { code: "mr", name: "Marathi" }, { code: "gu", name: "Gujarati" },
  { code: "bn", name: "Bengali" }, { code: "pa", name: "Punjabi" }, { code: "or", name: "Odia" }, { code: "as", name: "Assamese" },
];
export const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;
export const languageOptions = LANGUAGES.map((l) => ({ value: l.name, label: l.name }));

export const TEMPLATE_STATUS: Record<string, { label: string; variant: "neutral" | "info" | "success" | "danger" | "warning" }> = {
  DRAFT: { label: "Not sent for approval", variant: "neutral" },
  PENDING: { label: "WhatsApp is checking", variant: "info" },
  IN_APPEAL: { label: "WhatsApp is checking", variant: "info" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Refused", variant: "danger" },
  PAUSED: { label: "Paused by WhatsApp", variant: "warning" },
  DISABLED: { label: "Blocked by WhatsApp", variant: "danger" },
};

export type Heat = "hot" | "warm" | "cold";
export const heat = (score: number): Heat => (score >= 65 ? "hot" : score >= 40 ? "warm" : "cold");
export const HEAT: Record<Heat, { label: string; variant: "danger" | "warning" | "neutral" }> = {
  hot: { label: "Hot", variant: "danger" },
  warm: { label: "Warm", variant: "warning" },
  cold: { label: "Cold", variant: "neutral" },
};

/** Money of the ad accounts, which need not be rupees. */
export function money(v: number, currency?: string | null): string {
  if (!currency || currency === "INR") return `₹${formatIndian(Math.round(v))}`;
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
}

/** "+919876543210" → "+91 98765 43210" */
export function phoneText(p: string | null | undefined): string {
  if (!p) return "—";
  const n = /^\+91(\d{5})(\d{5})$/.exec(p);
  return n ? `+91 ${n[1]} ${n[2]}` : p;
}
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const isOpen = (l: Pick<Lead, "stage">) => l.stage !== "won" && l.stage !== "lost";
export const isOverdue = (l: Lead, now: number) => !!l.follow_up_at && isOpen(l) && new Date(l.follow_up_at).getTime() < now;

/** Time for <input type="datetime-local"> and back. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);

export const duration = (s: number | null | undefined) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "—");
