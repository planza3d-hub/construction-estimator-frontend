"use client";
import * as React from "react";
import { useMarketingSettings } from "@/lib/marketing/hooks";
import { studio } from "./api";
import { facesOf, photosOf } from "./art";
import { sceneWords, stockUrl } from "./design";
import { type Assets, type Drawable, photoKey } from "./draw";
import { loadFaces, loadFonts } from "./fonts";
import type { Brand, Design, Version } from "./types";

// Photos stay in memory while the page is open: every keystroke draws them again.
const ready = new Map<string, Drawable>();
const loading = new Map<string, Promise<void>>();
const broken = new Set<string>();

function image(url: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.src = url;
  return i.decode().then(() => i);
}
function clip(url: string): Promise<HTMLVideoElement> {
  return new Promise((ok, no) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => ok(v);
    v.onerror = () => no(new Error("clip"));
    v.src = url;
  });
}
function load(key: string): Promise<void> {
  let job = loading.get(key);
  if (!job) {
    const get = async () => {
      if (key.startsWith("stock:")) return image(stockUrl(key.slice(6), 2560));
      const b = await studio.file(key), url = URL.createObjectURL(b);
      return b.type.startsWith("video") ? clip(url) : image(url);
    };
    job = get().then((d) => { ready.set(key, d); broken.delete(key); }, () => { broken.add(key); loading.delete(key); });
    loading.set(key, job);
  }
  return job;
}
const keysOf = (v: Version) => v.scenes.flatMap((s) => [s.clip?.media, s.photo ? photoKey(s.photo) : null, ...photosOf(s).map(photoKey)]).filter((k): k is string => !!k);

export async function loadAll(d: Design, logo: string | null): Promise<Assets> {
  const keys = [...new Set([...keysOf(d), ...(logo ? [logo] : [])])];
  await Promise.all([...keys.map(load), letters(d.language, [d], wordsOf(d, d.language))]);
  return { photos: ready, logo: (logo && ready.get(logo)) || null };
}
const artFaces = (l: Version[]) => [...new Set(l.flatMap((v) => v.scenes.flatMap((s) => Object.values(s.art ?? {}).flatMap(facesOf))))].sort();
const letters = (language: string, l: Version[], words: string) => { const f = artFaces(l); return Promise.all([loadFonts(language, words), f.length ? loadFaces(language, f, words) : null]); };
const wordsOf = (d: Version, language: string) => [language, ...d.scenes.flatMap(sceneWords)].join(" ");

/** Everything the open design shows. A new object whenever something arrives. */
export function useAssets(d: Design, logo: string | null): { assets: Assets; ready: boolean; broken: string[] } {
  const [n, turn] = React.useReducer((x: number) => x + 1, 0);
  const keys = [...new Set([d, ...d.others].flatMap(keysOf).concat(logo ?? []))].sort().join(" ");
  // letters of a script come in parts; new words may need a new part
  const words = [...new Set([d, ...d.others].flatMap((v) => [...wordsOf(v, d.language)]))].sort().join("");
  const faces = artFaces([d, ...d.others]).join(), all = React.useRef<Version[]>([]);
  React.useEffect(() => { all.current = [d, ...d.others]; });
  const [fonts, setFonts] = React.useState("");
  React.useEffect(() => {
    let on = true;
    for (const k of keys.split(" ").filter(Boolean)) if (!ready.has(k)) void load(k).then(() => on && turn());
    return () => { on = false; };
  }, [keys]);
  React.useEffect(() => {
    let on = true;
    void letters(d.language, all.current, words).catch(() => {}).then(() => { if (on) { setFonts(d.language); turn(); } });
    return () => { on = false; };
  }, [d.language, words, faces]);
  return React.useMemo(() => {
    const list = keys.split(" ").filter(Boolean);
    return { assets: { photos: ready, logo: (logo && ready.get(logo)) || null }, ready: fonts === d.language && list.every((k) => ready.has(k) || broken.has(k)), broken: list.filter((k) => broken.has(k)) };
    // n: something was loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, logo, fonts, d.language, n]);
}

export function useBrand(): { brand: Brand; facts: string; language: string; loaded: boolean } {
  const s = useMarketingSettings().data;
  return React.useMemo(() => ({
    brand: { company: s?.company ?? "", phone: s?.company_phone ?? "", website: s?.website ?? "", rera: s?.rera ?? "", color: s?.brand_color ?? "#17384f", accent: s?.brand_accent ?? "#f2b33d", logo: s?.logo ?? null },
    facts: s ? [s.company, s.company_phone, s.website, s.address, s.services, s.cities, s.price_note, s.rera].join(" ") : "",
    language: s?.language ?? "Hindi",
    loaded: !!s,
  }), [s]);
}

// ── files ──

const canvas = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const jpeg = (c: HTMLCanvasElement, q: number, type = "image/jpeg") => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The photo could not be read."))), type, q));
function shrink(from: CanvasImageSource, w: number, h: number, max: number, paper = true) {
  const k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), x = c.getContext("2d")!;
  if (paper) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
  x.imageSmoothingQuality = "high";
  x.drawImage(from, 0, 0, c.width, c.height);
  return c;
}
export async function base64(b: Blob): Promise<string> {
  const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  return url.slice(url.indexOf(",") + 1);
}

/** Photos of a phone are far larger than any network shows; clips stay as they are. */
export async function upload(file: File, logo = false) {
  if (file.type.startsWith("video/")) {
    if (file.size > 48 * 1024 * 1024) throw new Error(`${file.name} is larger than 48 MB. Cut the video to the part you need.`);
    const url = URL.createObjectURL(file);
    try {
      const v = await clip(url).catch(() => { throw new Error(`This browser cannot play ${file.name}. Save it as MP4 (H.264) and try again.`); });
      const small = shrink(v, v.videoWidth, v.videoHeight, 1024);
      return await studio.addMedia({ file, name: file.name, small: await jpeg(small, 0.82), width: v.videoWidth, height: v.videoHeight, seconds: v.duration });
    } finally { URL.revokeObjectURL(url); }
  }
  const b = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error(`${file.name} cannot be read. Save it as JPG or PNG and try again.`); });
  if (logo) {
    const c = shrink(b, b.width, b.height, 64, false), d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    if (!d.some((v, i) => i % 4 === 3 && v > 20)) throw new Error("This logo file is empty: everything in it is transparent.");
  }
  const big = shrink(b, b.width, b.height, logo ? 900 : 2880, !logo), small = shrink(b, b.width, b.height, 1024);
  return studio.addMedia({ file: logo ? await jpeg(big, 1, "image/png") : await jpeg(big, 0.9), name: file.name, small: await jpeg(small, 0.82), width: big.width, height: big.height, origin: logo ? "logo" : "upload" });
}

/** An AI photo comes without its small copy, which Claude and the lists use. */
export async function finishAi(id: string) {
  const url = URL.createObjectURL(await studio.file(id));
  try {
    const i = await image(url), c = shrink(i, i.naturalWidth, i.naturalHeight, 1024);
    return await studio.addSmall(id, await base64(await jpeg(c, 0.82)), i.naturalWidth, i.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}

export async function voiceSound(id: string): Promise<Blob> { return studio.file(id); }

// ── saving on this computer ──

export function saveFile(b: Blob, name: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(b);
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Several files in one; pictures are packed already, so they are only put together. */
export async function zip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [], index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = new TextEncoder().encode(f.name), sum = crc(data);
    const head = (central: boolean) => {
      const b = new Uint8Array((central ? 46 : 30) + name.length), v = new DataView(b.buffer), o = central ? 2 : 0;
      v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      if (central) v.setUint16(4, 20, true);
      v.setUint16(4 + o, 20, true);
      v.setUint16(6 + o, 0x800, true); // names are UTF-8
      v.setUint16(12 + o, 0x21, true);
      v.setUint32(14 + o, sum, true);
      v.setUint32(18 + o, data.length, true);
      v.setUint32(22 + o, data.length, true);
      v.setUint16(26 + o, name.length, true);
      if (central) v.setUint32(42, at, true);
      b.set(name, central ? 46 : 30);
      return b;
    };
    const h = head(false);
    index.push(head(true));
    parts.push(h, data);
    at += h.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22)), size = index.reduce((a, b) => a + b.length, 0);
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: "application/zip" });
}
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|\n]+/g, " ").trim().slice(0, 60) || "design";
