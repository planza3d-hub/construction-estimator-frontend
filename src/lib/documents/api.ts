import { API_URL, ApiError, request, tokenStore } from "@/lib/api";
import type { JSONContent } from "@tiptap/core";
import type { AiEdits, AiReview, Company, Doc, DocData, DocDraft, DocRow, Kind, OpenPaper, OwnClause, OwnTemplate, Version } from "./types";

const d = (p = "") => `/docs${p}`;
const post = <T = void>(p: string, body: unknown = {}, signal?: AbortSignal) => request<T>(p, { method: "POST", body, signal });
export interface SignIt { slot: string; name: string; image: string; code?: string }
export interface FileIn { mime: string; data: string; name: string }

export const docs = {
  list: (q: { project?: string; bin?: boolean } = {}) => request<DocRow[]>(d(), { query: { project: q.project, bin: q.bin || undefined } }),
  read: (id: string) => request<Doc>(d(`/${id}`)),
  create: (b: DocDraft) => post<{ id: string }>(d(), b),
  save: (id: string, b: DocDraft) => request<{ rev: number }>(d(`/${id}`), { method: "PUT", body: b }),
  remove: (id: string) => request<void>(d(`/${id}`), { method: "DELETE" }),
  restore: (id: string) => post(d(`/${id}/restore`)),
  versions: (id: string) => request<Version[]>(d(`/${id}/versions`)),
  version: (v: string) => request<DocData>(d(`/versions/${v}`)),
  keep: (id: string, name: string) => post(d(`/${id}/versions`), { name }),
  step: (id: string, step: "ask" | "back" | "finish" | "approve" | "sent" | "reopen" | "cancel", note = "") => post<Doc>(d(`/${id}/steps/${step}`), { note }),
  share: (id: string, b: { on: boolean; phone: string; new_link?: boolean }) => post<Doc>(d(`/${id}/share`), b),
  sign: (id: string, b: SignIt) => post<Doc>(d(`/${id}/sign`), b),
  unsign: (id: string) => request<Doc>(d(`/${id}/sign`), { method: "DELETE" }),

  company: () => request<Company | null>(d("/company")),
  saveCompany: (c: Company) => request<Company>(d("/company"), { method: "PUT", body: c }),
  templates: () => request<OwnTemplate[]>(d("/templates")),
  addTemplate: (b: { kind: Kind; name: string; about: string; data: DocData }) => post<{ id: string }>(d("/templates"), b),
  changeTemplate: (id: string, b: { kind: Kind; name: string; about: string; data: DocData }) => request<void>(d(`/templates/${id}`), { method: "PUT", body: b }),
  deleteTemplate: (id: string) => request<void>(d(`/templates/${id}`), { method: "DELETE" }),
  clauses: () => request<OwnClause[]>(d("/clauses")),
  addClause: (b: { topic: string; name: string; content: JSONContent[] }) => post(d("/clauses"), b),
  deleteClause: (id: string) => request<void>(d(`/clauses/${id}`), { method: "DELETE" }),
  upload: async (file: Blob, name: string) => {
    const form = new FormData();
    form.append("file", file, name);
    return `file:${(await request<{ id: string }>(d("/files"), { method: "POST", form })).id}`;
  },

  ai: () => request<{ ready: boolean }>(d("/ai")),
  change: (b: { text: string; how: string; facts: string }, signal?: AbortSignal) => post<{ html: string }>(d("/ai/change"), b, signal),
  edit: (b: { paper: string; wish: string; facts: string; talk: string }, signal?: AbortSignal) => post<AiEdits>(d("/ai/edit"), b, signal),
  check: (b: { kind: Kind; paper: string; facts: string; side: string }, signal?: AbortSignal) => post<AiReview>(d("/ai/check"), b, signal),
  /** Gives the text so far, again and again, until it is whole. */
  write: async (b: { kind: Kind; wish: string; facts: string; model: string; files: Omit<FileIn, "name">[] }, seen: (text: string) => void, signal: AbortSignal): Promise<string> => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/docs/ai/write`, { method: "POST", signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenStore.get() ?? ""}` }, body: JSON.stringify(b) });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      throw new ApiError(0, "network_error", "Network error", null);
    }
    if (!res.ok) {
      const e = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
      throw new ApiError(res.status, e?.error?.code ?? "failed", e?.error?.message ?? "The assistant did not answer. Please try again.", null);
    }
    const r = res.body!.getReader(), utf = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      text += utf.decode(value, { stream: true });
      seen(text);
    }
    return text + utf.decode();
  },
};

const at = (key: string, p = "") => `/paper/${encodeURIComponent(key)}${p}`;
export const open = {
  page: (key: string, look: boolean) => request<OpenPaper>(at(key), { query: { look: look || undefined }, noAuthRedirect: true }),
  file: (key: string) => (id: string) => at(key, `/files/${id}`),
  sign: (key: string, b: SignIt) => request<void>(at(key, "/sign"), { method: "POST", body: b, noAuthRedirect: true }),
  decline: (key: string, b: { name: string; note: string; code: string }) => request<void>(at(key, "/decline"), { method: "POST", body: b, noAuthRedirect: true }),
};
