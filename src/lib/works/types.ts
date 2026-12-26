// What the works service sends (docs/api.md, "Works"). Money can arrive as text.
export type N = number | string;

export interface Site {
  project_id: string;
  name: string;
  customer_name: string;
  customer_phone: string;
  company: string;
  company_phone: string;
  pay_note: string;
  show_home: boolean;
  show_photos: boolean;
  show_payments: boolean;
  link_on: boolean;
  /** Only for roles that look after the customer page. */
  link_key: string | null;
  seen_at: string | null;
}
export interface Stage {
  id: string;
  name: string;
  percent: number;
  start_on: string | null;
  end_on: string | null;
  done_on: string | null;
}
export type SiteState = { started: false } | { started: true; site: Site; stages: Stage[] };

export interface SiteRow {
  project_id: string;
  name: string;
  customer: string;
  link_on: boolean;
  seen_at: string | null;
  progress: number;
  stage: string | null;
  late: number;
  last_photo: string | null;
  cover: string | null;
  changes: number;
  defects: number;
  bills: number | null;
  due: N | null;
}

export interface SitePhoto {
  id: string;
  file_id: string;
  stage_id: string | null;
  note: string;
  taken_on: string;
  shown?: boolean;
  by_name?: string;
}
export interface SiteDocument {
  id: string;
  kind: string;
  title: string;
  file_id: string;
  shown?: boolean;
  by_name?: string;
  created_at: string;
}

export type PayState = "paid" | "credit" | "due" | "late" | "later";
export interface Payment {
  id: string;
  title: string;
  amount: N;
  received: N;
  state: PayState;
  stage_id: string | null;
  stage: string | null;
  change_id: string | null;
  due_on: string | null;
  asked_on: string | null;
}
export interface Receipt {
  id: string;
  payment_id: string;
  title: string;
  amount: N;
  paid_on: string;
  method: string;
  reference: string;
  by_name?: string;
}
export interface Money {
  total: N;
  received: N;
  due: N;
  payments: Payment[];
  receipts: Receipt[];
}

export interface Line {
  what: string;
  unit: string;
  qty: N;
  rate: N | null;
  amount?: N | null;
}
export type ChangeStatus = "draft" | "sent" | "approved" | "declined" | "started" | "done";
export interface Change {
  id: string;
  number: number;
  title: string;
  reason: string;
  items: Line[];
  amount: N | null;
  gst_pct: N | null;
  total: N | null;
  extra_days: number;
  status: ChangeStatus;
  by_name?: string;
  sent_at: string | null;
  answered_at: string | null;
  answered_by: string | null;
  answered_how: "page" | "phone" | "paper" | "whatsapp" | null;
  recorded_by?: string | null;
  answer_note: string;
  created_at: string;
}
export interface ChangeDraft {
  title: string;
  reason: string;
  items: { what: string; unit: string; qty: number; rate: number }[];
  gst_pct: number;
  extra_days: number;
}

export interface Party {
  id: string;
  name: string;
  trade: string;
  phone: string;
  pan?: string;
  gstin?: string;
  orders: number;
}
export interface WorkOrder {
  id: string;
  project_id: string;
  party_id: string;
  number: number;
  title: string;
  status: "open" | "closed";
  start_on: string | null;
  end_on: string | null;
  terms: string;
  party: string;
  trade: string;
  phone: string;
  items: number;
  progress: number;
  unbilled: number;
  // the rest only for roles that see costs
  retention_pct?: N;
  tds_pct?: N;
  gst_pct?: N;
  value?: N;
  measured?: N;
  billed?: N;
  paid?: N;
  to_pay?: N;
  held?: N;
}
export interface Measure {
  id: string;
  bill_id: string | null;
  place: string;
  nos: N | null;
  length: N | null;
  breadth: N | null;
  height: N | null;
  qty: N;
  on_date: string;
  by_name: string;
}
export interface OrderItem {
  id: string;
  what: string;
  unit: string;
  qty: N;
  rate?: N;
  done: N;
  measures: Measure[];
}
export interface Bill {
  id: string;
  number: number;
  kind: "work" | "retention";
  lines: { what: string; unit: string; qty: N; upto: N; rate: N; amount: N }[];
  gross: N;
  retention: N;
  tds: N;
  gst: N;
  other: N;
  other_note: string;
  net: N;
  status: "made" | "approved" | "paid";
  by_name: string;
  approved_by: string | null;
  paid_on: string | null;
  reference: string;
  created_at: string;
}
export interface OrderDetail {
  order: WorkOrder;
  items: OrderItem[];
  bills?: Bill[];
}
export interface OrderDraft {
  party_id: string;
  title: string;
  start_on: string | null;
  end_on: string | null;
  retention_pct: number;
  tds_pct: number;
  gst_pct: number;
  terms: string;
  items: { id?: string; what: string; unit: string; qty: number; rate: number }[];
}
export interface MeasureDraft {
  place: string;
  qty?: number;
  nos?: number;
  length?: number;
  breadth?: number;
  height?: number;
  on_date: string;
  more?: boolean;
}

export type Result = "ok" | "fix" | "na";
export interface ReadyList {
  key: string;
  title: string;
  stage: string;
  points: string[];
}
export interface Check {
  id: string;
  list: string;
  title: string;
  place: string;
  points: { text: string; result: Result | null; note: string }[];
  done_at: string | null;
  by_name: string;
  created_at: string;
}
export type DefectStatus = "open" | "fixed" | "closed";
export interface Defect {
  id: string;
  number: number;
  title: string;
  place: string;
  note: string;
  urgent: boolean;
  party_id: string | null;
  party: string | null;
  due_on: string | null;
  status: DefectStatus;
  before_id: string | null;
  after_id: string | null;
  customer: boolean;
  by_name: string;
  closed_by: string | null;
  closed_at: string | null;
  created_at: string;
}
export type DefectDraft = Pick<Defect, "title" | "place" | "note" | "urgent" | "party_id" | "due_on"> & { status?: DefectStatus };

/** The customer's page. */
export interface CustomerPage {
  name: string;
  customer: string;
  company: string;
  company_phone: string;
  pay_note: string;
  show_home: boolean;
  show_photos: boolean;
  can_answer: boolean;
  stages: Stage[];
  photos: SitePhoto[];
  changes: Change[];
  documents: SiteDocument[];
  reports: Pick<Defect, "id" | "number" | "title" | "place" | "status" | "after_id" | "created_at">[];
  money: Money | null;
}
