// What a project already knows, for a new paper: facts for the fields, tables
// from the estimate, and notes for the assistant. Each part is asked for with
// the rights of the user; what may not be seen is simply left out.
import { api } from "@/lib/api";
import type { Estimate, Project } from "@/lib/types";
import { works } from "@/lib/works/api";
import type { Change, Money, Party, Site } from "@/lib/works/types";
import { unitLabel } from "@/lib/format";
import { humanize } from "@/lib/utils";
import type { Company, Kind } from "./types";
import { known } from "./fields";
import { money, paise } from "./words";

export interface Source {
  project: Project | null;
  estimate: Estimate | null;
  site: Site | null;
  money: Money | null;
  extra: Change[];
  names: { type?: string; quality?: string; address?: string };
}
const quiet = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export async function source(id: string | null): Promise<Source> {
  if (!id) return { project: null, estimate: null, site: null, money: null, extra: [], names: {} };
  const [project, site, money, extra, options] = await Promise.all([api.projects.get(id), quiet(works.site(id)), quiet(works.payments(id)), quiet(works.changes(id)), quiet(api.reference.options())]);
  const estimate = project.latest_estimate ? await quiet(api.estimates.get(project.latest_estimate.id)) : null;
  const i = project.intake;
  const subtype = options?.property_subtype?.find((o) => o.value === i?.property.subtype)?.label;
  return {
    project, estimate, money, extra: extra ?? [], site: site?.started ? site.site : null,
    names: {
      type: subtype ?? (i?.property.subtype ? humanize(i.property.subtype) : undefined),
      quality: i?.finishes.package ? humanize(i.finishes.package) : undefined,
      address: [project.name, i?.location.city, i?.location.district !== i?.location.city ? i?.location.district : null, i?.location.pincode].filter(Boolean).join(", "),
    },
  };
}
export const factsOf = (s: Source, company: Company | null, kind: Kind, party?: Party | null) => known({ company, project: s.project, site: s.site, party }, kind, s.names);

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\{\{/g, "{ {");
const n2 = (v: unknown) => paise(Number(v ?? 0));
const qty = (v: number) => String(Math.round(v * 100) / 100);
const cells = (kind: string, c: (string | number)[]) => `<tr data-kind="${kind}">${c.map((x) => `<td>${esc(String(x))}</td>`).join("")}</tr>`;
const top = (roles: [string, string][]) => `<tr>${roles.map(([r, n]) => `<th data-role="${r}">${n}</th>`).join("")}</tr>`;
const end = (span: number, gst: boolean) => `<tr data-kind="sub"><td colspan="${span}">Sub total</td><td></td></tr>${gst ? `<tr data-kind="pct"><td colspan="${span}">GST 18%</td><td></td></tr>` : ""}<tr data-kind="total"><td colspan="${span}">Total</td><td></td></tr><tr data-kind="words"><td colspan="${span + 1}"></td></tr>`;

/** The bill of quantities of the newest estimate; the same work on several floors is one line. */
export function boqTable(e: Estimate): string {
  const roles: [string, string][] = [["sr", "No."], ["what", "Description"], ["unit", "Unit"], ["qty", "Qty"], ["rate", "Rate (₹)"], ["amount", "Amount (₹)"]];
  let out = "";
  for (const s of e.boq) {
    const lines = new Map<string, { what: string; unit: string; qty: number; amount: number }>();
    for (const i of s.items) {
      const key = `${i.description}|${i.unit}`, was = lines.get(key) ?? { what: i.description, unit: i.unit, qty: 0, amount: 0 };
      was.qty += i.quantity; was.amount += Number(i.amount ?? 0);
      lines.set(key, was);
    }
    const list = [...lines.values()].filter((l) => l.qty > 0);
    if (!list.length) continue;
    out += `<tr data-kind="section"><td colspan="6">${esc(s.title)}</td></tr>`;
    for (const l of list) { const q = Number(qty(l.qty)) || l.qty; out += cells("item", ["", l.what, unitLabel(l.unit), qty(l.qty), l.amount ? money(l.amount / q) : "", ""]); }
  }
  return `<table data-smart="1">${top(roles)}${out}${end(5, true)}</table>`;
}
/** One line for each part of the work. */
export function summaryTable(e: Estimate): string {
  return `<table data-smart="1">${top([["sr", "No."], ["what", "Part of the work"], ["amount", "Amount (₹)"]])}${e.by_work_head.filter((h) => Number(h.amount) > 0).map((h) => cells("item", ["", h.title, money(Number(h.amount))])).join("")}${end(2, true)}</table>`;
}
export function materialTable(e: Estimate, codes?: Set<string>): string {
  const list = e.materials.filter((m) => m.purchase_quantity > 0 && (!codes || codes.has(m.code)));
  const roles: [string, string][] = [["sr", "No."], ["what", "Material"], ["hsn", "HSN"], ["unit", "Unit"], ["qty", "Qty"], ["rate", "Rate (₹)"], ["gst", "GST %"], ["amount", "Amount (₹)"]];
  return `<table data-smart="1">${top(roles)}${list.map((m) => {
    const rate = m.amount ? money(Number(m.amount) / m.purchase_quantity) : "";
    return cells("item", ["", m.name, "", unitLabel(m.purchase_unit), qty(m.purchase_quantity), rate, m.gst_pct || "", ""]);
  }).join("")}<tr data-kind="sub"><td colspan="7">Sub total</td><td></td></tr><tr data-kind="linetax"><td colspan="7">GST</td><td></td></tr><tr data-kind="total"><td colspan="7">Total</td><td></td></tr><tr data-kind="words"><td colspan="8"></td></tr></table>`;
}
export function payTable(m: Money): string {
  return `<table data-smart="1">${top([["sr", "No."], ["what", "Stage"], ["add", "Received (₹)"], ["amount", "Amount (₹)"]])}${m.payments.map((p) => cells("item", ["", p.title, money(Number(p.received)), money(Number(p.amount))])).join("")}<tr data-kind="total"><td colspan="2">Total</td><td></td><td></td></tr></table>`;
}
export const extraTable = (c: Change) => `<table data-smart="1">${top([["sr", "No."], ["what", "Work"], ["unit", "Unit"], ["qty", "Qty"], ["rate", "Rate (₹)"], ["amount", "Amount (₹)"]])}${c.items.map((i) => cells("item", ["", i.what, i.unit, qty(Number(i.qty)), money(Number(i.rate)), ""])).join("")}<tr data-kind="sub"><td colspan="5">Sub total</td><td></td></tr>${Number(c.gst_pct) ? `<tr data-kind="pct"><td colspan="5">GST ${Number(c.gst_pct)}%</td><td></td></tr>` : ""}<tr data-kind="total"><td colspan="5">Total</td><td></td></tr><tr data-kind="words"><td colspan="6"></td></tr></table>`;

/** For the assistant: short, and without bank details. */
export function brief(s: Source, fields: Record<string, string>, long = true): string {
  const today = new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date());
  const f = Object.entries(fields).filter(([k, v]) => v && k !== "company.bank").map(([k, v]) => `{{${k}}} = ${v.replace(/\n/g, ", ")}`);
  const out = [`Today: ${today}`, "Values of fields:", ...f];
  const e = s.estimate;
  if (e && long) {
    out.push("Estimate of the project, without GST (₹):", ...e.by_work_head.map((h) => `${h.title}: ${n2(h.amount)}`));
    out.push("Materials to buy (name; quantity; rate):", ...e.materials.filter((m) => m.purchase_quantity > 0).slice(0, 40).map((m) => `${m.name}; ${qty(m.purchase_quantity)} ${m.purchase_unit}; ${m.amount ? n2(Number(m.amount) / m.purchase_quantity) : "no rate"}; GST ${m.gst_pct}%`));
    out.push("Work (item; quantity; rate):", ...e.boq.flatMap((b) => b.items.slice(0, 8).map((i) => `${i.description}; ${qty(i.quantity)} ${i.unit}; ${n2(i.unit_rate)}`)).slice(0, 60));
  }
  if (s.money?.payments.length && long) out.push("Payment plan of the customer (stage; amount; received; state):", ...s.money.payments.map((p) => `${p.title}; ${n2(p.amount)}; ${n2(p.received)}; ${p.state}`));
  if (s.extra.length && long) out.push("Extra work (title; total; days; state):", ...s.extra.slice(0, 20).map((c) => `${c.title}; ${n2(c.total)}; ${c.extra_days}; ${c.status}`));
  return out.join("\n");
}
