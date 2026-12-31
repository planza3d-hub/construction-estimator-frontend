import { request } from "@/lib/api";
import type { Design, Page, Revision, Settings } from "./types";

const at = (id: string, rest = "") => `/structural/${id}${rest}`;

export const structure = {
  read: (id: string) => request<Page>(at(id)),
  save: (id: string, s: Settings) => request<Page>(at(id, "/settings"), { method: "PUT", body: s }),
  /** Design with other settings and keep nothing. */
  attempt: (id: string, s: Settings, signal?: AbortSignal) => request<Design>(at(id, "/try"), { method: "POST", body: s, signal }),
  run: (id: string, b: { settings?: Settings; note?: string }) => request<Page>(at(id, "/run"), { method: "POST", body: b }),
  revision: (id: string, n: number) => request<{ design: Design; settings: Settings; line: Revision }>(at(id, `/revisions/${n}`)),
  approve: (id: string, n: number, b: { engineer: string; registration: string; remarks: string }) => request<Page>(at(id, `/revisions/${n}/approval`), { method: "PUT", body: b }),
  withdraw: (id: string, n: number) => request<Page>(at(id, `/revisions/${n}/approval`), { method: "DELETE" }),
};
