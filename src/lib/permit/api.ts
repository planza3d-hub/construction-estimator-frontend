import { request } from "@/lib/api";
import type { Facts, PermitPage, PermitStatus, SetLine, Setup } from "./types";

const at = (id: string, rest = "") => `/permits/${id}${rest}`;

/** JSON together with files. */
function form(data: unknown, files: File[] = []) {
  const f = new FormData();
  f.append("data", JSON.stringify(data));
  files.forEach((x) => f.append("file", x, x.name));
  return f;
}

export interface NewStep {
  kind: string;
  on: string;
  revision?: number | null;
  number?: string;
  office?: string;
  text?: string;
  valid_until?: string | null;
}

export const permit = {
  read: (id: string) => request<PermitPage>(at(id)),
  status: (id: string) => request<PermitStatus>(at(id, "/status")),
  save: (id: string, s: Setup) => request<PermitPage>(at(id, "/setup"), { method: "PUT", body: s }),
  /** Measure with another setup and keep nothing. */
  attempt: (id: string, s: Setup, signal?: AbortSignal) => request<Facts>(at(id, "/try"), { method: "POST", body: s, signal }),
  keep: (id: string, note: string) => request<PermitPage>(at(id, "/sets"), { method: "POST", body: { note } }),
  set: (id: string, n: number) => request<{ facts: Facts; setup: Setup; line: SetLine }>(at(id, `/sets/${n}`)),
  step: (id: string, b: NewStep, files: File[]) => request<PermitPage>(at(id, "/events"), { method: "POST", form: form(b, files) }),
  dropStep: (id: string, step: string) => request<PermitPage>(at(id, `/events/${step}`), { method: "DELETE" }),
  paper: (id: string, key: string, b: { state: string; note: string }, files: File[]) => request<PermitPage>(at(id, `/papers/${key}`), { method: "PUT", form: form(b, files) }),
  dropFile: (id: string, file: string) => request<PermitPage>(at(id, `/files/${file}`), { method: "DELETE" }),
  filePath: (id: string, file: string) => at(id, `/files/${file}`),
};
