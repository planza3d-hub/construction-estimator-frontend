import type { JSONContent } from "@tiptap/core";

export type Kind =
  | "proposal" | "quotation" | "boq" | "agreement" | "subcontract" | "intent" | "purchase_order" | "enquiry" | "comparison" | "work_order" | "invoice" | "proforma" | "payment_request" | "receipt"
  | "credit_note" | "ra_bill" | "extra_work" | "challan" | "measurement" | "site_report" | "minutes" | "instruction" | "notice" | "letter" | "handover" | "completion" | "no_dues" | "offer"
  | "appointment" | "experience" | "salary" | "other";
export type Status = "draft" | "review" | "final" | "sent" | "signed" | "declined" | "cancelled";

/** The letterhead and what else is printed about the company. Pictures are ids of stored files. */
export interface Company {
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  gstin?: string;
  pan?: string;
  cin?: string;
  rera?: string;
  signatory?: string;
  role?: string;
  bank?: { name?: string; holder?: string; account?: string; ifsc?: string; branch?: string; upi?: string };
  logo?: string;
  stamp?: string;
  /** The usual look of new papers. */
  look?: LookKey;
  accent?: string;
  head?: HeadStyle;
  foot?: FootStyle;
  foot_text?: string;
  /** Office only: never leaves with a paper. */
  numbers?: Partial<Record<Kind, string>>;
  starts?: Partial<Record<Kind, number>>;
  approval?: boolean;
}

export type LookKey = "site" | "classic" | "blueprint" | "slate" | "terracotta" | "forest" | "royal" | "plain";
export type HeadStyle = "band" | "side" | "centre" | "line" | "corner" | "boxed" | "picture" | "none";
export type FootStyle = "line" | "band" | "simple" | "picture" | "none";
export type CoverStyle = "photo" | "split" | "block" | "frame";

export interface Cover {
  style: CoverStyle;
  title: string;
  sub: string;
  /** "file:<id>" or a picture that comes with the software. */
  image: string;
}
export interface Page {
  size: "A4" | "A5" | "A3" | "Letter" | "Legal";
  wide: boolean;
  /** Millimetres. */
  margin: { t: number; r: number; b: number; l: number };
  look: LookKey;
  accent: string;
  font: string;
  headFont: string;
  /** Points. */
  text: number;
  line: number;
  head: { style: HeadStyle; first: boolean; image?: string };
  foot: { style: FootStyle; text: string; pages: boolean; image?: string };
  mark: string;
  border: boolean;
  cover: Cover | null;
  /** As it was when the paper was made; a finished paper keeps it. */
  company?: Company;
}

export interface Remark {
  id: string;
  text: string;
  by: string;
  at: string;
  done?: boolean;
}
export interface DocData {
  content: JSONContent;
  page: Page;
  /** Values by field, as printed. */
  fields: Record<string, string>;
  /** Fields the user typed: the project does not overwrite them. */
  own?: string[];
  remarks?: Remark[];
}

export interface DocHead {
  id: string;
  kind: Kind;
  guard: "open" | "money" | "people";
  title: string;
  number: string | null;
  revision: number;
  project_id: string | null;
  project_name: string;
  party: string;
  amount: number | string | null;
  due_on: string | null;
  status: Status;
  rev: number;
  share_on: boolean;
  seen_count: number;
  seen_at: string | null;
  by_name: string;
  mine: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}
export interface DocRow extends DocHead {
  preview: Pick<DocData, "content" | "page" | "fields">;
}
export interface Signed {
  slot: string;
  name: string;
  image: string;
  how: "office" | "link";
  code_ok: boolean;
  print: string;
  at: string;
}
export interface DocEvent {
  what: string;
  note: string;
  by_name: string;
  at: string;
}
export interface Doc extends DocHead {
  data: DocData;
  share_key: string | null;
  share_phone: string | null;
  signs: Signed[];
  events: DocEvent[];
}
export interface DocDraft {
  kind: Kind;
  title: string;
  project_id: string | null;
  project_name: string;
  party: string;
  amount: number | null;
  due_on: string | null;
  data: DocData;
  rev?: number;
}
export interface Version {
  id: string;
  name: string;
  title: string;
  by_name: string;
  created_at: string;
}
export interface OwnTemplate {
  id: string;
  kind: Kind;
  name: string;
  about: string;
  data: DocData;
  by_name: string;
  mine: boolean;
  updated_at: string;
}
export interface OwnClause {
  id: string;
  topic: string;
  name: string;
  content: JSONContent[];
  by_name: string;
}
export interface OpenPaper {
  kind: Kind;
  title: string;
  number: string | null;
  status: Status;
  data: DocData;
  signs: Signed[];
  needs_code: boolean;
  company: Company | null;
}

export interface Slot {
  id: string;
  who: "company" | "client" | "witness";
  label: string;
}

export interface AiChange {
  op: "replace" | "after" | "remove";
  block: number;
  html: string;
  what: string;
}
export interface AiEdits {
  reply: string;
  changes: AiChange[];
  ask: string[];
}
export interface AiFinding {
  level: "must" | "should" | "could";
  title: string;
  why: string;
  block: number | null;
  fix: AiChange | null;
}
export interface AiReview {
  summary: string;
  findings: AiFinding[];
}
