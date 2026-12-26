// Names, colours and small sums of the site pages.
import type { ChangeStatus, DefectStatus, N, PayState, Stage } from "./types";

export const PAY: Record<PayState, { label: string; variant: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  paid: { label: "Paid", variant: "success" },
  due: { label: "Due now", variant: "warning" },
  late: { label: "Overdue", variant: "danger" },
  later: { label: "Later", variant: "neutral" },
  credit: { label: "Credit", variant: "info" },
};
export const CHANGE: Record<ChangeStatus, { label: string; variant: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  draft: { label: "Draft", variant: "neutral" },
  sent: { label: "Waiting for the customer", variant: "warning" },
  approved: { label: "Approved, can start", variant: "success" },
  declined: { label: "Declined", variant: "danger" },
  started: { label: "Work going on", variant: "info" },
  done: { label: "Done", variant: "success" },
};
export const DEFECT: Record<DefectStatus, { label: string; variant: "success" | "warning" | "danger" }> = {
  open: { label: "To repair", variant: "danger" },
  fixed: { label: "Repaired, check it", variant: "warning" },
  closed: { label: "Closed", variant: "success" },
};
export const HOW = { page: "on the customer page", phone: "by phone", paper: "on paper", whatsapp: "on WhatsApp" };
export const METHODS = ["Bank transfer", "UPI", "Cheque", "Cash", "Home loan", "Card"];
export const TRADES = ["Masonry", "Bar bending", "Shuttering", "Plaster", "Plumbing", "Electrical", "Tiling", "Carpentry", "Painting", "False ceiling", "Fabrication", "Waterproofing", "Excavation", "Cleaning"];
export const DOCUMENTS = ["Agreement", "Approved drawings", "Completion certificate", "Occupancy certificate", "Test reports", "Warranty", "Manual", "Electrical and plumbing drawings", "Keys and meters", "Other"];
export const UNITS = ["m²", "m³", "m", "sqft", "rft", "nos", "kg", "MT", "bag", "day", "lump sum"];

/** The usual way to spread the price over a house or flat; the shares can be changed. */
export const USUAL_PLAN: { title: string; percent: number; stage?: string }[] = [
  { title: "Booking", percent: 10 },
  { title: "Foundation finished", percent: 15, stage: "Foundation" },
  { title: "Structure finished", percent: 25, stage: "Structure" },
  { title: "Brickwork finished", percent: 15, stage: "Brickwork" },
  { title: "Plaster finished", percent: 10, stage: "Plaster" },
  { title: "Flooring finished", percent: 10, stage: "Flooring" },
  { title: "Painting finished", percent: 10, stage: "Painting" },
  { title: "Handover", percent: 5, stage: "Handover" },
];

export const num = (v: N | null | undefined) => Number(v ?? 0);
/** To the paisa, as the server rounds. */
export const paise = (v: number) => Math.sign(v) * (Math.round(Math.abs(v) * 100 + 1e-6) / 100);
/** Text field to number; empty or wrong is not a number. */
export const read = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(/[,\s₹]/g, "")));

export const progressOf = (stages: Stage[]) => (stages.length ? Math.round(stages.reduce((n, s) => n + s.percent, 0) / stages.length) : 0);

/** Today in India, as in the database. */
export const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Opens WhatsApp with a ready text; the person presses send. */
export function whatsapp(phone: string, text: string) {
  const d = phone.replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`;
}
