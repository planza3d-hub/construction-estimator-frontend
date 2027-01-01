import { request } from "@/lib/api";
import type {
  Advice, AssistantGuide, Broadcast, Call, Campaign, Channel, Chat, Connections, Lead, LeadChange, LeadDetail, Left,
  MarketingSettings, NewLead, Choices, Outcome, Overview, Provider, TemplateDraft, TemplateList,
} from "./types";

const m = (p: string) => `/marketing/${p}`;
const post = <T>(p: string, body: unknown = {}) => request<T>(m(p), { method: "POST", body });

export const marketing = {
  overview: (days: number) => request<Overview>(m("overview"), { query: { days }, signal: AbortSignal.timeout(10_000) }),
  /** Claude looks at the figures. Costs money on every call. */
  advice: (days: number) => request<Advice>(m("advice"), { method: "POST", query: { days } }),
  sync: () => post<{ new: number; accounts: number; problems: string[] }>("sync"),

  campaigns: (days: number) => request<Campaign[]>(m("campaigns"), { query: { days } }),
  switchCampaign: (id: string, active: boolean) => request<void>(m(`campaigns/${id}`), { method: "PATCH", body: { active } }),

  leads: () => request<Lead[]>(m("leads")),
  lead: (id: string) => request<LeadDetail>(m(`leads/${id}`)),
  addLead: (b: NewLead) => post<{ id: string; new: boolean }>("leads", b),
  importLeads: (rows: NewLead[]) => post<{ new: number; known: number; errors: { row: number; error: string }[] }>("leads/import", rows),
  changeLead: (id: string, b: LeadChange) => request<Lead>(m(`leads/${id}`), { method: "PATCH", body: b }),
  deleteLead: (id: string) => request<void>(m(`leads/${id}`), { method: "DELETE" }),
  note: (id: string, text: string, kind: "note" | "call" | "message" = "note") => post<void>(`leads/${id}/notes`, { text, kind }),
  read: (id: string) => post<void>(`leads/${id}/read`),
  send: (id: string, b: { text?: string; template?: string; extra?: string }) => post<void>(`leads/${id}/messages`, b),
  fill: (id: string, template: string, extra = "") =>
    post<{ text: string; subject: string; missing: string[] }>(`leads/${id}/text`, { template, extra }),
  suggest: (id: string) => post<{ text: string }>(`leads/${id}/reply`),

  calls: () => request<Call[]>(m("calls")),
  call: (id: string) => request<Call>(m(`calls/${id}`)),
  startCalls: (leads: string[], purpose: string, at?: string) => post<{ queued: number; at: string; skipped: Left[] }>("calls", { leads, purpose, at }),
  stopCall: (id: string) => request<void>(m(`calls/${id}`), { method: "DELETE" }),
  callResult: (id: string, outcome: Outcome, summary: string) =>
    request<void>(m(`calls/${id}`), {
      method: "PATCH",
      body: { outcome, summary, budget: null, city: null, requirement: null, visit_at: null, call_back_at: null, concerns: [], to_do: [] },
    }),
  recording: (id: string) => request<Blob>(m(`calls/${id}/recording`), { blob: true }),
  assistant: () => request<AssistantGuide>(m("assistant")),

  chats: () => request<Chat[]>(m("chats")),
  broadcasts: () => request<Broadcast[]>(m("broadcasts")),
  broadcast: (b: { name: string; template: string; extra: string; leads: string[]; dry_run?: boolean }) =>
    post<{ send: number; skipped: Left[]; problem?: string | null }>("broadcasts", b),

  templates: () => request<TemplateList>(m("templates")),
  saveTemplate: (b: TemplateDraft) => post<{ id: string }>("templates", b),
  deleteTemplate: (id: string) => request<void>(m(`templates/${id}`), { method: "DELETE" }),
  submitTemplate: (id: string) => post<{ status: string }>(`templates/${id}/submit`),
  write: (b: { channel: Channel; about: string; language: string; base?: string }) =>
    post<{ drafts: { title: string; subject: string; body: string }[] }>("write", b),

  settings: () => request<MarketingSettings>(m("settings")),
  saveSettings: (b: MarketingSettings) => request<MarketingSettings>(m("settings"), { method: "PUT", body: b }),
  connections: () => request<Connections>(m("connections")),
  connect: (p: Provider, b: Record<string, string>) => post<{ ok?: true; go?: string; choose?: Choices }>(`connections/${p}`, b),
  disconnect: (p: Provider) => request<void>(m(`connections/${p}`), { method: "DELETE" }),

  loadExample: () => post<void>("example"),
  removeExample: () => request<void>(m("example"), { method: "DELETE" }),
};
