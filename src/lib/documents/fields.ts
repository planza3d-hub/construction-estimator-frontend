// Facts that fill themselves in. A field stands on the paper as {{key}}; its
// value comes from the project, the company or what the user typed once.
import type { JSONContent } from "@tiptap/core";
import type { Project } from "@/lib/types";
import type { Party, Site } from "@/lib/works/types";
import { formatIndian } from "@/lib/format";
import type { Company, DocData, Kind } from "./types";
import { KINDS } from "./kinds";
import { money, rupees } from "./words";

export const FIELDS: { group: string; items: [string, string][] }[] = [
  { group: "Customer", items: [["client.name", "Customer name"], ["client.address", "Customer address"], ["client.phone", "Customer phone"], ["client.gstin", "Customer GSTIN"]] },
  { group: "The other side", items: [["party.name", "Name"], ["party.address", "Address"], ["party.phone", "Phone"], ["party.gstin", "GSTIN"], ["party.pan", "PAN"], ["party.trade", "Trade"]] },
  { group: "Project", items: [["project.name", "Project name"], ["project.address", "Site address"], ["project.city", "City"], ["project.area", "Built-up area"], ["project.floors", "Floors"], ["project.type", "Type of building"], ["project.quality", "Quality"]] },
  { group: "This document", items: [["doc.number", "Document number"], ["doc.date", "Date"], ["doc.due", "Due date"], ["doc.title", "Title"], ["sum.total", "Total amount"], ["sum.words", "Total in words"]] },
  { group: "Your company", items: [["company.name", "Company name"], ["company.address", "Company address"], ["company.phone", "Company phone"], ["company.email", "Company email"], ["company.website", "Website"], ["company.gstin", "Company GSTIN"], ["company.pan", "Company PAN"], ["company.bank", "Bank details"], ["company.signatory", "Who signs"], ["company.role", "Position of who signs"]] },
];
// "Their" fits a supplier, a contractor and an employee alike
const NAMES = new Map(FIELDS.flatMap((g) => g.items.map(([k, n]) => [k, k.startsWith("party.") ? `Their ${/^[A-Z]{2}/.test(n) ? n : n.toLowerCase()}` : n] as const)));

export function fieldName(key: string): string {
  const known = NAMES.get(key);
  if (known) return known;
  const t = key.replace(/^x\./, "").replace(/_/g, " ").trim();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\b(gst|gstin|pan|ra|po|boq|tds|hsn|sac|rera|rcc|ifsc|upi|esi|pf|id)\b/gi, (x) => x.toUpperCase()).replace(/ [a-z]$/, (x) => x.toUpperCase());
}
export type Input = "date" | "money" | "number" | "long" | "text";
export function inputOf(key: string): Input {
  if (/\.address$|_address$|\.bank$|_details$|scope/.test(key)) return "long";
  if (key === "doc.date" || key === "doc.due" || /(^x\.|_)(date|on)$|_date\b|_by_date$/.test(key)) return "date";
  if (/(price|amount|advance|sum|salary|fee|cost|rent|wage)s?$/.test(key)) return "money";
  if (/(days|months|years|percent|count|number_of_\w+)$/.test(key)) return "number";
  return "text";
}
export const newKey = (name: string) => `x.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 50) || "field"}`;
export const FIELD = /\{\{\s*([a-z]+\.[a-z0-9_]+)\s*\}\}/g;

export const longDate = (d: Date | string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(typeof d === "string" ? new Date(`${d.slice(0, 10)}T12:00:00`) : d);
/** What a typed value looks like on paper. */
export function shown(key: string, v: string): string {
  const t = v.trim();
  if (!t) return "";
  const kind = inputOf(key);
  if (kind === "date" && /^\d{4}-\d{2}-\d{2}$/.test(t)) return longDate(t);
  if (kind === "money" && /^\d+(\.\d+)?$/.test(t)) return `₹${formatIndian(Number(t), t.includes(".") ? 2 : 0)}`;
  return t;
}

/** A web address as it is printed. */
export const bare = (url?: string) => url?.replace(/^https?:\/\//i, "").replace(/\/$/, "");
const lines = (...p: (string | null | undefined | false)[]) => p.map((x) => (x || "").trim()).filter(Boolean).join("\n");
export function bankLines(b: Company["bank"]): string {
  if (!b) return "";
  return lines(b.holder && `Account name: ${b.holder}`, b.account && `Account number: ${b.account}`, b.name && `Bank: ${b.name}${b.branch ? `, ${b.branch}` : ""}`, b.ifsc && `IFSC: ${b.ifsc}`, b.upi && `UPI: ${b.upi}`);
}

export interface Known {
  company: Company | null;
  project?: Project | null;
  site?: Site | null;
  party?: Party | null;
}
/** What the software knows by itself. Empty values are left out. */
export function known(k: Known, kind: Kind, names: { type?: string; quality?: string; address?: string } = {}): Record<string, string> {
  const c = k.company, i = k.project?.intake;
  const area = k.project?.latest_estimate?.built_up_area_sqft;
  const v: Record<string, string | null | undefined> = {
    "company.name": c?.name, "company.address": c?.address, "company.phone": c?.phone, "company.email": c?.email, "company.website": bare(c?.website), "company.gstin": c?.gstin, "company.pan": c?.pan,
    "company.bank": bankLines(c?.bank), "company.signatory": c?.signatory, "company.role": c?.role,
    "client.name": k.site?.customer_name || k.project?.client_name, "client.phone": k.site?.customer_phone,
    "project.name": k.project?.name, "project.address": names.address, "project.city": i?.location.city, "project.type": names.type, "project.quality": names.quality,
    "project.area": area ? `${formatIndian(area)} sq ft` : null, "project.floors": i?.building.floors_above_ground ? (i.building.floors_above_ground === 1 ? "Ground floor" : `Ground + ${i.building.floors_above_ground - 1}`) : null,
  };
  if (k.party) Object.assign(v, { "party.name": k.party.name, "party.phone": k.party.phone, "party.gstin": k.party.gstin, "party.pan": k.party.pan, "party.trade": k.party.trade });
  void kind;
  return Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => !!x[1]));
}

export const sums = (total: number | null): Record<string, string> => (total === null ? {} : { "sum.total": `₹${money(total)}`, "sum.words": rupees(total) });

/** Every field on a paper, in reading order, with the text around the page too. */
export function onPaper(d: Pick<DocData, "content" | "page">): string[] {
  const out: string[] = [];
  const add = (k: string) => { if (!out.includes(k)) out.push(k); };
  const text = (t?: string) => { for (const m of (t ?? "").matchAll(FIELD)) add(m[1]); };
  const walk = (n: JSONContent) => {
    if (n.type === "field") add(String(n.attrs?.key));
    if (n.type === "signs") for (const s of n.attrs?.slots ?? []) text(s.label);
    n.content?.forEach(walk);
  };
  text(d.page.cover?.title); text(d.page.cover?.sub);
  walk(d.content);
  text(d.page.foot.text);
  return out;
}
/** Not asked from the user: they fill themselves in later. */
export const ITSELF = new Set(["doc.number", "sum.total", "sum.words", "doc.title"]);

export const fill = (t: string, value: (key: string) => string) => t.replace(FIELD, (_, k: string) => value(k) || "…");
export const partyKey = (kind: Kind) => (["Customer", "Receiver"].includes(KINDS[kind].party) ? "client.name" : "party.name");
