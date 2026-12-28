import type { OpenHome, Room, ScanResult } from "./types";

export const ACCENT = "#f7ce51";
/** Dark or light words on a colour. */
export function onAccent(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150 ? "#14181c" : "#ffffff";
}
export const goodColour = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : ACCENT);

/** The named rooms that still exist, or, without names, stops along the way. */
export function roomsOf(scans: { id: string; result: ScanResult | null }[], rooms: Room[] | undefined): { rooms: Room[]; named: boolean } {
  const real = (rooms ?? []).filter((r) => scans.some((s) => s.id === r.scan && s.result?.parts[r.part]));
  if (real.length) {
    const order = (r: Room) => scans.findIndex((s) => s.id === r.scan) * 1e6 + r.from;
    return { rooms: [...real].sort((a, b) => order(a) - order(b)), named: true };
  }
  const out: Room[] = [];
  for (const s of scans) {
    const st = s.result?.stills ?? [], jump = Math.max(1, Math.round(st.length / 8));
    for (let i = 0; i < st.length; i += jump) {
      const a = st[i], next = st.slice(i, i + jump).filter((x) => x.part === a.part);
      out.push({ id: `${s.id.slice(0, 6)}-${i}`, name: `Stop ${out.length + 1}`, note: "", scan: s.id, part: a.part, from: a.at, to: next[next.length - 1].at + 1, best: a.at, still: a.file });
    }
  }
  return { rooms: out, named: false };
}

/** Phone number as WhatsApp wants it; ten digits are Indian. */
export function waNumber(phone: string) {
  const d = phone.replace(/\D/g, "").replace(/^0+/, "");
  return d.length === 10 ? `91${d}` : d;
}
export function howLong(s: number) {
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min${s % 60 >= 1 && m < 10 ? ` ${Math.round(s % 60)} s` : ""}` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const posterOf = (h: Pick<OpenHome, "scans" | "data">) => { const s = h.scans[0]; return s ? { scan: s.id, file: s.result.poster, v: s.result.v } : null; };
