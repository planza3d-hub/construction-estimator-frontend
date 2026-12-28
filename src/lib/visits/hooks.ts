"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_URL, ApiError, errorMessage, tokenStore } from "@/lib/api";
import { docs } from "@/lib/documents/api";
import { sendFilm, visits } from "./api";
import type { HomeData, Quality, Scan } from "./types";

const busy = (s?: Pick<Scan, "state"> | null) => s?.state === "waiting" || s?.state === "working";
export const useHomes = () => useQuery({ queryKey: ["visits", "list"], queryFn: visits.list, refetchInterval: (q) => (q.state.data?.some((h) => busy(h.scan) || h.now) ? 5000 : 30_000) });
export const useHome = (id: string) => useQuery({ queryKey: ["visits", "home", id], queryFn: () => visits.read(id), refetchInterval: (q) => (q.state.data?.scans.some(busy) ? 3000 : false), refetchOnWindowFocus: false });
export const useLinks = (id: string, on = true) => useQuery({ queryKey: ["visits", "links", id], queryFn: () => visits.links(id), refetchInterval: 8000, enabled: on });
export const useBuilder = () => useQuery({ queryKey: ["visits", "builder"], queryFn: visits.builder, refetchInterval: 20_000 }).data;

export function useVisitsDo<A, R>(fn: (a: A) => Promise<R>, opts: { done?: string; then?: (r: R, a: A) => void } = {}) {
  const q = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (r, a) => { if (opts.done) toast.success(opts.done); opts.then?.(r, a); return q.invalidateQueries({ queryKey: ["visits"] }); }, onError: (e) => toast.error(errorMessage(e)) });
}

// ---------- films on their way ----------
// They keep going while one looks at other pages of the software.
export interface Sending { sent: number; size: number; error: string | null; stop: () => void }
let going = new Map<string, Sending>();
const eyes = new Set<() => void>();
const put = (id: string, s: Sending | null) => { going = new Map(going); if (s) going.set(id, s); else going.delete(id); eyes.forEach((f) => f()); };
const watch = (f: () => void) => { eyes.add(f); return () => { eyes.delete(f); }; };
const EMPTY = new Map<string, Sending>();
export const useSending = () => React.useSyncExternalStore(watch, () => going, () => EMPTY);

if (typeof window !== "undefined") addEventListener("beforeunload", (e) => { if ([...going.values()].some((s) => !s.error)) e.preventDefault(); });

/** Sends the film and starts the building when it has arrived. */
export function useSend() {
  const q = useQueryClient();
  return React.useCallback(async (file: File, scan: { id: string; piece: number }, from = 0) => {
    const stop = new AbortController(), base = { size: file.size, error: null, stop: () => stop.abort() };
    put(scan.id, { ...base, sent: from });
    try {
      await sendFilm(file, scan, from, (sent) => put(scan.id, { ...base, sent }), stop.signal);
      await visits.startScan(scan.id);
      put(scan.id, null);
    } catch (e) {
      if (stop.signal.aborted) put(scan.id, null);
      else { put(scan.id, { ...base, sent: from, error: errorMessage(e) }); toast.error(errorMessage(e)); }
    }
    void q.invalidateQueries({ queryKey: ["visits"] });
  }, [q]);
}
export async function newScan(home: string, file: File, quality: Quality) {
  return visits.addScan(home, { name: file.name, size: file.size, quality });
}
export function filmProblem(f: File): string | null {
  if (!/\.(mp4|mov|m4v|mkv|webm)$/i.test(f.name)) return "Please choose a video: MP4 or MOV from a phone or camera.";
  if (f.size > 6 * 1024 ** 3) return "This video is larger than 6 GB. Please film in 4K at 30 pictures a second, or upload two shorter videos.";
  return null;
}

/** What the letterhead already knows, so nobody types it again. */
export async function fromLetterhead(): Promise<Partial<HomeData>> {
  const c = await docs.company().catch((e) => { if (e instanceof ApiError) return null; throw e; });
  if (!c) return {};
  const logo = c.logo?.startsWith("file:") ? await small(c.logo.slice(5)).catch(() => undefined) : undefined;
  return { company: c.name, logo, accent: c.accent, contact: { name: c.signatory, phone: c.phone, whatsapp: c.phone, email: c.email } };
}
/** The logo as a small picture that travels with the page. */
async function small(id: string): Promise<string | undefined> {
  const r = await fetch(`${API_URL}/docs/files/${id}`, { headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}` } });
  if (!r.ok) return undefined;
  const p = await createImageBitmap(await r.blob()), k = Math.min(1, 320 / Math.max(p.width, p.height)), c = document.createElement("canvas");
  c.width = Math.round(p.width * k); c.height = Math.round(p.height * k);
  c.getContext("2d")!.drawImage(p, 0, 0, c.width, c.height);
  const u = c.toDataURL("image/webp", 0.9);
  return u.length < 120_000 ? u : undefined;
}
