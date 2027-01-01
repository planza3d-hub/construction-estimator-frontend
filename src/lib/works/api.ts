import { API_URL, request } from "@/lib/api";
import type { FloorPlan, ProjectIntake } from "@/lib/types";
import type {
  Change, ChangeDraft, Check, CustomerPage, Defect, DefectDraft, MeasureDraft, Money, OrderDetail, OrderDraft, Party, ReadyList, Result,
  Site, SiteDocument, SitePhoto, SiteRow, SiteState, Stage, WorkOrder,
} from "./types";

const w = (p: string) => `/works/${p}`;
const of = (project: string, p = "") => w(`projects/${project}${p}`);
const post = <T = void>(p: string, body: unknown = {}) => request<T>(p, { method: "POST", body });
const patch = <T = void>(p: string, body: unknown) => request<T>(p, { method: "PATCH", body });
const put = <T = void>(p: string, body: unknown) => request<T>(p, { method: "PUT", body });
const del = (p: string) => request<void>(p, { method: "DELETE" });

const upload = (path: string, file: Blob, name: string, fields: Record<string, string | null | undefined>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
  form.append("file", file, name);
  return request<void>(path, { method: "POST", form });
};

export type SiteSettings = Omit<Site, "project_id" | "name" | "link_key" | "seen_at">;

export const works = {
  sites: () => request<SiteRow[]>(w("sites"), { signal: AbortSignal.timeout(10_000) }),
  site: (id: string) => request<SiteState>(of(id)),
  start: (id: string, start_on: string | null) => post(of(id), { start_on }),
  settings: (id: string, b: SiteSettings) => patch(of(id), b),
  newLink: (id: string) => post(of(id, "/link")),

  saveStages: (id: string, stages: (Pick<Stage, "name" | "start_on" | "end_on"> & { id?: string })[]) => put(of(id, "/stages"), stages),
  progress: (stage: string, percent: number) => patch<{ asked: number }>(w(`stages/${stage}`), { percent }),

  photos: (id: string) => request<SitePhoto[]>(of(id, "/photos")),
  addPhoto: (id: string, file: Blob, name: string, f: { note: string; stage_id: string | null; taken_on: string; shown: boolean }) => upload(of(id, "/photos"), file, name, { ...f, shown: String(f.shown) }),
  changePhoto: (photo: string, b: { note?: string; shown?: boolean }) => patch(w(`photos/${photo}`), b),
  deletePhoto: (photo: string) => del(w(`photos/${photo}`)),

  documents: (id: string) => request<SiteDocument[]>(of(id, "/documents")),
  addDocument: (id: string, file: Blob, name: string, f: { kind: string; title: string; shown: boolean }) => upload(of(id, "/documents"), file, name, { ...f, shown: String(f.shown) }),
  changeDocument: (doc: string, b: { title?: string; shown?: boolean }) => patch(w(`documents/${doc}`), b),
  deleteDocument: (doc: string) => del(w(`documents/${doc}`)),

  payments: (id: string) => request<Money>(of(id, "/payments")),
  plan: (id: string, total: number, parts: { title: string; percent: number; stage_id: string | null }[]) => post(of(id, "/payments/plan"), { total, parts }),
  addPayment: (id: string, b: { title: string; amount: number; stage_id: string | null; due_on: string | null }) => post(of(id, "/payments"), b),
  changePayment: (payment: string, b: { title: string; amount: number; stage_id: string | null; due_on: string | null; ask: boolean }) => patch(w(`payments/${payment}`), b),
  deletePayment: (payment: string) => del(w(`payments/${payment}`)),
  receive: (id: string, b: { payment_id: string | null; amount: number; paid_on: string; method: string; reference: string }) => post(of(id, "/receipts"), b),
  deleteReceipt: (receipt: string) => del(w(`receipts/${receipt}`)),

  changes: (id: string) => request<Change[]>(of(id, "/changes")),
  addChange: (id: string, b: ChangeDraft) => post<{ id: string }>(of(id, "/changes"), b),
  editChange: (change: string, b: ChangeDraft) => put(w(`changes/${change}`), b),
  deleteChange: (change: string) => del(w(`changes/${change}`)),
  stepChange: (change: string, step: "send" | "back" | "approve" | "decline" | "start" | "done", b: { by?: string; how?: string; note?: string } = {}) => post(w(`changes/${change}/${step}`), b),

  parties: () => request<Party[]>(w("parties")),
  addParty: (b: Omit<Party, "id" | "orders">) => post<{ id: string }>(w("parties"), b),
  changeParty: (party: string, b: Omit<Party, "id" | "orders">) => put(w(`parties/${party}`), b),
  orders: (id: string) => request<WorkOrder[]>(of(id, "/orders")),
  order: (order: string) => request<OrderDetail>(w(`orders/${order}`)),
  addOrder: (id: string, b: OrderDraft) => post<{ id: string }>(of(id, "/orders"), b),
  changeOrder: (order: string, b: OrderDraft) => put(w(`orders/${order}`), b),
  deleteOrder: (order: string) => del(w(`orders/${order}`)),
  orderStatus: (order: string, open: boolean) => post(w(`orders/${order}/status`), { open }),
  measure: (item: string, b: MeasureDraft) => post<{ qty: number }>(w(`items/${item}/measures`), b),
  deleteMeasure: (measure: string) => del(w(`measures/${measure}`)),
  bill: (order: string, other: number, other_note: string) => post<{ id: string }>(w(`orders/${order}/bills`), { other, other_note }),
  releaseRetention: (order: string) => post<{ id: string }>(w(`orders/${order}/retention`)),
  deleteBill: (bill: string) => del(w(`bills/${bill}`)),
  stepBill: (bill: string, step: "approve" | "pay", b: { paid_on?: string; reference?: string } = {}) => post(w(`bills/${bill}/${step}`), b),

  lists: () => request<ReadyList[]>(w("lists")),
  checks: (id: string) => request<Check[]>(of(id, "/checks")),
  addCheck: (id: string, b: { list?: string; title?: string; place: string; points?: string[] }) => post<{ id: string }>(of(id, "/checks"), b),
  saveCheck: (check: string, b: { place: string; marks: { result: Result | null; note: string }[]; finish: boolean }) => patch<{ defects: number }>(w(`checks/${check}`), b),
  deleteCheck: (check: string) => del(w(`checks/${check}`)),
  defects: (id: string) => request<Defect[]>(of(id, "/defects")),
  addDefect: (id: string, b: DefectDraft) => post<{ id: string }>(of(id, "/defects"), b),
  changeDefect: (defect: string, b: DefectDraft) => patch(w(`defects/${defect}`), b),
  deleteDefect: (defect: string) => del(w(`defects/${defect}`)),
  defectPhoto: (defect: string, file: Blob, name: string, when: "before" | "after") => upload(w(`defects/${defect}/photo`), file, name, { when }),
};

/** The customer's page: the key in the link is the only right it needs. */
const at = (key: string, p = "") => `/shared/${encodeURIComponent(key)}${p}`;
export const customer = {
  page: (key: string, look: boolean) => request<CustomerPage>(at(key), { query: { look: look || undefined }, noAuthRedirect: true }),
  home: (key: string) => request<{ name: string; city: string; intake: ProjectIntake; plans: FloorPlan[] }>(at(key, "/home"), { noAuthRedirect: true }),
  fileUrl: (key: string, file: string) => `${API_URL}${at(key, `/files/${file}`)}`,
  answer: (key: string, change: string, b: { approve: boolean; name: string; code: string; note: string }) => request<void>(at(key, `/changes/${change}`), { method: "POST", body: b, noAuthRedirect: true }),
  report: (key: string, b: { title: string; place: string }) => request<void>(at(key, "/defects"), { method: "POST", body: b, noAuthRedirect: true }),
};
