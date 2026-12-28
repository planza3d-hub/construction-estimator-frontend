// A new paper: a template, the letterhead of the company and what is known.
import type { JSONContent } from "@tiptap/core";
import type { Party } from "@/lib/works/types";
import type { Company, DocData, DocDraft, Kind, OwnTemplate, Page } from "./types";
import type { FileIn } from "./api";
import { KINDS } from "./kinds";
import { onPaper, partyKey } from "./fields";
import { toPaper, toHtml } from "./html";
import { newPage } from "./looks";
import { boqTable, extraTable, factsOf, materialTable, payTable, summaryTable, type Source } from "./project";
import type { Ready } from "./templates";
import { workPaper } from "./smart";

export const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
export const inDays = (n: number) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

/** One card of the gallery, ready-made or the company's own. */
export interface Start {
  id: string;
  kind: Kind;
  name: string;
  about: string;
  own?: OwnTemplate;
  data: DocData;
}
export function fromReady(r: Ready, company: Company | null): Start {
  const page = newPage(company, company?.look ? undefined : r.look);
  if (r.cover) page.cover = { ...r.cover };
  return { id: r.id, kind: r.kind, name: r.name, about: r.about, data: { content: toPaper(r.html), page, fields: {} } };
}
export const fromOwn = (t: OwnTemplate): Start => ({ id: t.id, kind: t.kind, name: t.name, about: t.about, own: t, data: t.data });

/** Without what is only for the office. */
export function printed(c: Company | null | undefined): Company | undefined {
  if (!c) return undefined;
  const { numbers: _n, starts: _s, approval: _a, ...rest } = c;
  void _n; void _s; void _a;
  return rest;
}

/** What a project can put into the price table of a paper. */
export function fromProject(kind: Kind, s: Source): { name: string; html: string } | null {
  const e = s.estimate;
  if (kind === "boq" && e?.boq.length) return { name: "the bill of quantities of the project", html: boqTable(e) };
  if ((kind === "quotation" || kind === "proposal" || kind === "agreement") && e?.by_work_head.length) return { name: "the estimate of the project, part by part", html: summaryTable(e) };
  if ((kind === "purchase_order" || kind === "enquiry") && e?.materials.length) return { name: "all materials of the project, to shorten afterwards", html: materialTable(e) };
  if (kind === "payment_request" && s.money?.payments.length) return { name: "the payment plan of the customer", html: payTable(s.money) };
  if (kind === "extra_work" && s.extra[0]) return { name: `the newest extra work, “${s.extra[0].title}”`, html: extraTable(s.extra[0]) };
  return null;
}
/** Puts a table in the place of the first price table. */
function withTable(content: JSONContent, html: string): JSONContent {
  const table = toPaper(html).content!.find((n) => n.type === "table")!;
  const list = content.content ?? [], i = list.findIndex((n) => n.type === "table" && n.attrs?.smart && !n.attrs?.base);
  return { ...content, content: i < 0 ? [...list, table] : list.map((n, k) => (k === i ? table : n)) };
}

// The ready templates show made-up lines so that one sees how they look.
const words = (n?: JSONContent): string => (n?.text ?? "") + (n?.content ?? []).map(words).join("");
const isSample = (t: JSONContent) => {
  if (t.type !== "table" || !t.attrs?.smart || t.attrs?.base) return false;
  const roles = (t.content?.[0]?.content ?? []).map((c) => c.attrs?.role);
  return (t.content ?? []).some((r) => r.attrs?.kind === "item" && (r.content ?? []).some((c, i) => ["qty", "rate"].includes(roles[i]) && Number(words(c).replace(/,/g, "")) > 1));
};
export const hasExamples = (c: JSONContent) => (c.content ?? []).some(isSample);
/** The same paper with two empty lines in the place of the examples. */
export function noExamples(c: JSONContent): JSONContent {
  const empty = (r: JSONContent): JSONContent => ({ ...r, content: r.content?.map((x) => ({ ...x, content: [{ type: "paragraph" }] })) });
  return { ...c, content: c.content?.map((t) => {
    if (!isSample(t)) return t;
    const rows = t.content ?? [], item = empty(rows.find((r) => r.attrs?.kind === "item")!), at = rows.findIndex((r) => r.attrs?.kind === "item" || r.attrs?.kind === "section");
    const rest = rows.filter((r) => r.attrs?.kind !== "item" && r.attrs?.kind !== "section");
    return { ...t, content: [...rest.slice(0, at), item, structuredClone(item), ...rest.slice(at)] };
  }) };
}

const DUE: Partial<Record<Kind, number>> = { proposal: 30, quotation: 30, boq: 30, proforma: 15, invoice: 15, payment_request: 7, enquiry: 7, offer: 7 };

export interface Making {
  kind: Kind;
  title: string;
  content: JSONContent;
  page: Page;
  company: Company | null;
  source: Source;
  party?: Party | null;
  partyName?: string;
  table?: string;
  fields?: Record<string, string>;
}
export function make(m: Making): DocDraft {
  const { company, kind, source } = m;
  let content = structuredClone(m.content);
  if (m.table) content = withTable(content, m.table);
  const own: Record<string, string> = { ...m.fields };
  if (m.party) { for (const [k, v] of Object.entries(factsOf({ ...source, project: null, site: null }, null, kind, m.party))) if (k.startsWith("party.")) own[k] = v; }
  if (m.partyName) own[partyKey(kind)] = m.partyName;
  const days = DUE[kind];
  const facts: Record<string, string> = { ...(days ? { "doc.due": inDays(days) } : {}), "doc.date": today(), ...factsOf(source, company, kind), ...own };
  const page: Page = { ...m.page, company: printed(company) };
  const on = onPaper({ content, page });
  const fields = Object.fromEntries(on.filter((k) => facts[k]).map((k) => [k, facts[k]]));
  const sum = workPaper(content, (k) => facts[k] ?? "");
  return {
    kind, title: m.title, project_id: source.project?.id ?? null, project_name: source.project?.name ?? "", party: facts[partyKey(kind)] ?? "", amount: KINDS[kind].money ? sum : null,
    due_on: KINDS[kind].due && on.includes("doc.due") ? (facts["doc.due"] ?? null) : null, data: { content, page, fields: { ...fields, ...own }, own: Object.keys(own) },
  };
}
export const modelOf = (s: Start) => (s.id === "blank" ? "" : toHtml(s.data.content));

// ---------------------------------------------------------------- files

/** Photos and PDFs for the assistant: small enough to send. */
export async function readFile(f: File): Promise<FileIn> {
  if (f.type === "application/pdf") {
    if (f.size > 12 * 1024 * 1024) throw new Error(`${f.name} is too large. PDFs may have 12 MB.`);
    return { mime: f.type, name: f.name, data: await base64(f) };
  }
  if (!f.type.startsWith("image/")) throw new Error(`${f.name}: only photos, PDF and Word files (.docx) can be read.`);
  const bmp = await createImageBitmap(f).catch(() => { throw new Error(`${f.name} could not be opened as a picture.`); });
  const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return { mime: "image/jpeg", name: f.name, data: c.toDataURL("image/jpeg", 0.88).split(",")[1] };
}
const base64 = (b: Blob) => new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).split(",")[1]); r.onerror = () => no(new Error("The file could not be read.")); r.readAsDataURL(b); });
/** A picture to put on a paper, not larger than the page needs. */
export async function shrink(f: Blob, most = 1800): Promise<Blob> {
  const bmp = await createImageBitmap(f).catch(() => { throw new Error("This file could not be opened as a picture."); });
  if (f.size < 900_000 && Math.max(bmp.width, bmp.height) <= most && /png|jpeg|webp/.test(f.type)) return f;
  const s = Math.min(1, most / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error("The picture could not be made smaller."))), f.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.88));
}
