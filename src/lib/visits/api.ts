import { API_URL, ApiError, request, tokenStore } from "@/lib/api";
import type { Home, HomeData, HomeRow, Link, LiveWord, OfficeNote, OpenHome, Purpose, Quality } from "./types";

const v = (p = "") => `/visits${p}`;
const post = <T = void>(p: string, body: unknown = {}) => request<T>(p, { method: "POST", body });
export interface HomeDraft { title: string; purpose: Purpose; project_id: string | null; data: HomeData }
export interface LinkDraft { for_name: string; for_phone: string; is_on: boolean; ends_at: string | null }
export interface RoomRead { rooms: { name: string; from: number; to: number; best: number; note: string }[]; about: string }

export const visits = {
  list: () => request<HomeRow[]>(v()),
  builder: () => request<{ on: boolean; waiting: number; names_rooms: boolean }>(v("/builder")),
  read: (id: string) => request<Home>(v(`/${id}`)),
  create: (b: HomeDraft) => post<{ id: string }>(v(), b),
  save: (id: string, b: HomeDraft) => request<void>(v(`/${id}`), { method: "PUT", body: b }),
  remove: (id: string) => request<void>(v(`/${id}`), { method: "DELETE" }),
  addScan: (home: string, b: { name: string; size: number; quality: Quality }) => post<{ id: string; piece: number }>(v(`/${home}/scans`), b),
  startScan: (id: string, quality?: Quality) => post(v(`/scans/${id}/start`), quality ? { quality } : {}),
  removeScan: (id: string) => request<void>(v(`/scans/${id}`), { method: "DELETE" }),
  readRooms: (id: string) => post<RoomRead>(v(`/scans/${id}/read`)),
  links: (home: string) => request<{ links: Link[]; notes: OfficeNote[] }>(v(`/${home}/links`)),
  addLink: (home: string, b: LinkDraft) => post<{ id: string; key: string }>(v(`/${home}/links`), b),
  changeLink: (id: string, b: LinkDraft) => request<void>(v(`/links/${id}`), { method: "PUT", body: b }),
  removeLink: (id: string) => request<void>(v(`/links/${id}`), { method: "DELETE" }),
  answer: (id: string, b: { answer: string; done: boolean }) => request<void>(v(`/notes/${id}`), { method: "PUT", body: b }),
  say: (link: string, w: LiveWord) => post<{ there: boolean }>(v(`/links/${link}/live`), w),
  hear: (link: string, on: (w: LiveWord) => void, stop: AbortSignal) => hear(v(`/links/${link}/live`), true, on, stop),
};

const t = (key: string, p = "") => `/tour/${encodeURIComponent(key)}${p}`;
export const tour = {
  open: (key: string) => request<OpenHome>(t(key), { noAuthRedirect: true }),
  file: (key: string, scan: string, name: string, ver: string) => `${API_URL}${t(key, `/files/${scan}/${name}`)}?v=${ver}`,
  here: (key: string, b: { sitting: string; rooms: Record<string, number>; seconds: number; device: string }) => request<void>(t(key, "/here"), { method: "POST", body: b, noAuthRedirect: true }),
  note: (key: string, b: { kind: string; text?: string; room?: string; place?: unknown; name?: string; phone?: string; on_day?: string | null }) => request<{ id: string; liked: boolean }>(t(key, "/notes"), { method: "POST", body: b, noAuthRedirect: true }),
  say: (key: string, w: LiveWord) => request<void>(t(key, "/live"), { method: "POST", body: w, noAuthRedirect: true }),
  hear: (key: string, on: (w: LiveWord) => void, stop: AbortSignal) => hear(t(key, "/live"), false, on, stop),
};

/** Listens line by line, and starts again when the line ends. */
async function hear(path: string, signed: boolean, on: (w: LiveWord) => void, stop: AbortSignal) {
  for (let wait = 500; !stop.aborted; wait = Math.min(15_000, wait * 2)) {
    try {
      const r = await fetch(API_URL + path, { signal: stop, headers: signed ? { Authorization: `Bearer ${tokenStore.get() ?? ""}` } : {} });
      if (r.status === 404 || r.status === 401 || r.status === 403 || r.status === 422) return;
      if (r.ok && r.body) {
        const from = r.body.getReader(), utf = new TextDecoder();
        for (let rest = ""; ; ) {
          const { done, value } = await from.read();
          if (done) break;
          wait = 500;
          const lines = (rest + utf.decode(value, { stream: true })).split("\n");
          rest = lines.pop()!;
          for (const l of lines) if (l.trim()) try { on(JSON.parse(l) as LiveWord); } catch { /* half a line */ }
        }
      }
    } catch { /* the network was away */ }
    if (!stop.aborted) await new Promise((f) => setTimeout(f, wait));
  }
}

/** Sends a film piece by piece; a broken connection goes on where it stopped. */
export async function sendFilm(file: File, scan: { id: string; piece: number }, from: number, tell: (sent: number) => void, stop: AbortSignal) {
  let at = from, tries = 0;
  while (at < file.size) {
    try {
      at = await new Promise<number>((done, fail) => {
        const x = new XMLHttpRequest(), off = () => x.abort();
        x.open("PUT", `${API_URL}/visits/scans/${scan.id}/film?at=${at}`);
        x.setRequestHeader("Authorization", `Bearer ${tokenStore.get() ?? ""}`);
        x.setRequestHeader("Content-Type", "application/octet-stream");
        x.upload.onprogress = (e) => tell(at + e.loaded);
        x.onload = () => {
          stop.removeEventListener("abort", off);
          let b: { got?: number; error?: { code: string; message: string } } = {};
          try { b = JSON.parse(x.responseText); } catch { /* not ours */ }
          if (x.status < 300 && typeof b.got === "number") done(b.got);
          else fail(new ApiError(x.status, b.error?.code ?? "failed", b.error?.message ?? "The video could not be sent.", null));
        };
        x.onerror = () => fail(new ApiError(0, "network_error", "The connection broke. We try again.", null));
        x.onabort = () => fail(new DOMException("stopped", "AbortError"));
        stop.addEventListener("abort", off, { once: true });
        x.send(file.slice(at, at + scan.piece));
      });
      tries = 0;
      tell(at);
    } catch (e) {
      // only a broken line is worth another try
      if (stop.aborted || !(e instanceof ApiError) || (e.status > 0 && e.status < 500) || ++tries > 8) throw e;
      await new Promise((f) => setTimeout(f, 1000 * tries));
    }
  }
}
