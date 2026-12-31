// The help center's own calls (docs/api.md, Help center).
import { request } from "@/lib/api";
import type { AlertData, AlertSettings, Ask, Channel, DeskRow, Figures, Impact, Made, Row, State, Talk, Where } from "./types";

const at = (w: Where) => ("key" in w ? `/support/${encodeURIComponent(w.key)}` : `/help/requests/${w.id}`);
const as = (w: Where) => ({ team: "team" in w && w.team ? true : undefined });

function letter(data: object, files: File[]): FormData {
  const f = new FormData();
  f.append("data", JSON.stringify(data));
  files.forEach((x) => f.append("file", x, x.name));
  return f;
}

export const help = {
  mine: () => request<Row[]>("/help/requests"),
  badge: () => request<{ mine: number; desk: number }>("/help/badge"),
  ask: (a: Ask, files: File[]) => request<Made>("/help/requests", { method: "POST", form: letter(a, files) }),
  /** Without an account. */
  askOpen: (a: Ask, files: File[]) => request<Made>("/support/requests", { method: "POST", form: letter(a, files) }),

  read: (w: Where) => request<Talk>(at(w), { query: as(w) }),
  say: (w: Where, words: { text: string; note?: boolean; solved?: boolean }, files: File[]) => request<void>(`${at(w)}/messages`, { method: "POST", query: as(w), form: letter(words, files) }),
  solved: (w: Where) => request<void>(`${at(w)}/solved`, { method: "POST" }),
  stars: (w: Where, stars: number, note: string) => request<void>(`${at(w)}/stars`, { method: "POST", body: { stars, note } }),
  file: (w: Where, id: string) => request<Blob>("key" in w ? `${at(w)}/files/${id}` : `/help/files/${id}`, { blob: true }),

  desk: (q: { state: string; kind: string; q: string }) => request<{ list: DeskRow[]; figures: Figures }>("/help/desk", { query: q }),
  people: () => request<{ id: string; name: string }[]>("/help/desk/people"),
  change: (id: string, b: { state?: State; impact?: Impact; assignee?: string }) => request<void>(`/help/desk/${id}`, { method: "PATCH", body: b }),
  remove: (id: string) => request<void>(`/help/desk/${id}`, { method: "DELETE" }),

  settings: () => request<AlertSettings>("/help/settings"),
  save: (d: AlertData) => request<void>("/help/settings", { method: "PUT", body: d }),
  connect: (c: Channel, b: object) => request<void>(`/help/settings/${c}`, { method: "PUT", body: b }),
  disconnect: (c: Channel) => request<void>(`/help/settings/${c}`, { method: "DELETE" }),
  test: (c: Channel) => request<void>(`/help/settings/${c}/test`, { method: "POST" }),
  again: (id: string) => request<void>(`/help/alerts/${id}/send`, { method: "POST" }),
};
