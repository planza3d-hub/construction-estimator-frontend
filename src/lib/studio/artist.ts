// How a design comes about: Claude understands the wish and writes the words,
// composes each picture, looks at what came out together with what was measured
// in it, and improves it. Only then the user sees it.
import { ApiError } from "@/lib/api";
import { type Ask, type RawArt, studio } from "./api";
import { TRANSITIONS, inspect, readLayers } from "./art";
import { base64, loadAll } from "./assets";
import { STOCK, fromPlan, listed, toRaw } from "./design";
import { type Assets, natural, photoKey, senderOf } from "./draw";
import { still } from "./film";
import { type Brand, type Design, type Format, type Kind, type PhotoRef, SIZE, type Transition, type Version } from "./types";

export interface Wish { kind: Kind; format: Format; language: string; wish: string; photos: PhotoRef[]; brand: Brand }
/** `state`: how far each suggestion is. */
export interface Progress { design: Design | null; state: ("start" | "drawn" | "done" | "failed")[] }

const PICTURE = 0.7;
const ready = (): PhotoRef[] => STOCK.map((p) => ({ stock: p.name }));
const one = (d: Design, v: Version): Design => ({ ...d, plain: false, ...v, others: [] });
export const hasArt = (v: Version, f: Format) => v.scenes.every((s) => s.art?.[f]?.length);

/** Everything about colours and sender that the composition has to know. */
function facts(d: Design, brand: Brand, logo: Assets["logo"]): string {
  const b = senderOf(d, brand), size = logo && natural(logo);
  return [
    `Sender: ${b.company || "not named"}. ${d.sender ? "Only the name is known: brand writes it; contact draws nothing, so leave it out." : size ? `brand draws the logo, ${(size[0] / size[1]).toFixed(1)} times as wide as high; its colours are unknown, so give it a calm ground.` : "There is no logo, brand writes the name."}`,
    ...(d.sender ? [] : [`contact shows: ${[d.show.phone && b.phone, d.show.website && b.website.replace(/^https?:\/\/(www\.)?|\/$/g, ""), d.show.rera && b.rera && `RERA ${b.rera}`].filter(Boolean).join(", ") || "nothing, leave it out"}.`, `Colours of the brand: ${b.color} and ${b.accent}. Let them appear where they suit the idea; the occasion and the wish come first.`]),
  ].join("\n");
}

/** The chosen photos as Claude sees them; the company's own are fetched by the server. */
async function seen(photos: PhotoRef[], chosen: number, assets: Assets) {
  const list = listed(photos) as NonNullable<Ask["photos"]>;
  for (const [i, p] of photos.slice(0, chosen).entries()) {
    const img = "stock" in p && assets.photos.get(photoKey(p));
    if (!img) continue;
    const [w, h] = natural(img), k = 800 / Math.max(w, h), c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(img, 0, 0, c.width, c.height);
    list[i].jpeg = c.toDataURL("image/jpeg", 0.8).split(",")[1];
  }
  return list;
}

/** A second try when the connection or Claude stumbles; what the user has to settle is said at once. */
async function again<T>(f: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try { return await f(); } catch (e) {
    if (signal?.aborted || (e instanceof ApiError && e.status > 0 && e.status < 500) || (e instanceof ApiError && e.status === 503)) throw e;
    await new Promise((ok) => setTimeout(ok, 2500));
    signal?.throwIfAborted();
    return f();
  }
}

/** What is wrong with the drawn design, scene by scene. */
export async function faults(d: Design, brand: Brand): Promise<string[]> {
  const assets = await loadAll(d, brand.logo);
  return d.scenes.flatMap((s, index) => (s.art?.[d.format] ? inspect({ design: d, index, layers: s.art[d.format]!, assets, brand: senderOf(d, brand) }).issues.map((x) => (d.scenes.length > 1 ? `Scene ${index + 1}: ${x}` : x)) : []));
}

const put = (d: Design, r: RawArt, photos: PhotoRef[], only: number[]): Design => ({
  ...d, plain: false,
  scenes: d.scenes.map((s, at) => { const i = only.indexOf(at); if (i < 0) return s; const layers = readLayers(r.scenes[i].layers, d.format, photos); return { ...s, art: { ...s.art, [d.format]: layers }, transition: TRANSITIONS.includes(r.scenes[i].transition as Transition) ? (r.scenes[i].transition as Transition) : "fade" }; }),
});

/** One round with Claude. `look`: the drawn pictures to judge, else the first composition. */
async function round(d: Design, brand: Brand, more: PhotoRef[], signal?: AbortSignal, look?: { of: Design; note: string }, part?: (d: Design) => void, which?: number[]): Promise<Design> {
  const assets = await loadAll(d, brand.logo), { now, photos } = toRaw(d, more), chosen = toRaw(d, []).photos.length;
  let pages: string[] | undefined;
  if (look) {
    const a = await loadAll(look.of, brand.logo);
    pages = await Promise.all(look.of.scenes.map((_, i) => still(look.of, i, a, brand, { scale: PICTURE, quality: 0.86 }).then(base64)));
  }
  const words = facts(d, brand, assets.logo), list = await seen(photos, chosen, assets);
  // one scene per request, side by side: a whole film in one takes longer than a connection may stay open
  const ask = async (x: Design, only: number[]) => ({ only, r: await again(() => studio.compose({ kind: d.kind, format: d.format, language: d.language, wish: d.wish, now: x === d ? now : toRaw(x, more).now, photos: list, words, pages, faults: look?.note, only: d.scenes.length > 1 ? only : undefined }, signal), signal) });
  const parts = (which?.length ? which : d.scenes.map((_, i) => i)).map((i) => [i]);
  let out = d;
  const take = ({ only, r }: Awaited<ReturnType<typeof ask>>) => { out = put(out, r, photos, only); part?.(out); };
  if (look) await Promise.all(parts.map((p) => ask(d, p).then(take)));
  else {
    // the first scene sets the colours and letters for the others
    take(await ask(d, parts[0]));
    const lead = out;
    await Promise.all(parts.slice(1).map((p) => ask(lead, p).then(take)));
  }
  if (!hasArt(out, d.format)) throw new Error("empty");
  return out;
}

/** The scenes that something is wrong with; none for a single picture. */
const scenesOf = (l: string[]) => [...new Set(l.flatMap((x) => { const m = /^Scene (\d+):/.exec(x); return m ? [Number(m[1]) - 1] : []; }))];
const listOf = (l: string[]) => l.join("\n").slice(0, 6000);

/** Looks at the design and improves it until nothing measurable is wrong, at most `most` times. */
async function improve(d: Design, brand: Brand, more: PhotoRef[], most: number, signal?: AbortSignal): Promise<Design> {
  let best = d, wrong = await faults(d, brand);
  for (let i = 0; i < most && (i === 0 || wrong.length); i++) {
    const next = await round(best, brand, more, signal, { of: best, note: listOf(wrong) }, undefined, i ? scenesOf(wrong) : undefined).catch((e) => { if (signal?.aborted) throw e; return null; });
    if (!next) break;
    const left = await faults(next, brand);
    // after the first look the taste of the juror counts, later only what can be measured
    if (i > 0 && left.length >= wrong.length) break;
    [best, wrong] = [next, left];
  }
  return best;
}

/** From a wish to finished suggestions. A suggestion that fails keeps a ready-made layout. */
export async function create(o: Wish, say: (p: Progress) => void, signal: AbortSignal): Promise<Design> {
  const plan = await again(() => studio.plan({ kind: o.kind, format: o.format, language: o.language, wish: o.wish, photos: listed(o.photos) }, signal), signal);
  let d = fromPlan(plan, { ...o, speaker: "priya" });
  let why: unknown;
  const state: Progress["state"] = [d, ...d.others].map(() => "start");
  const set = (i: number, v: Version, s: Progress["state"][number]) => {
    const scenes = v.scenes;
    d = i ? { ...d, others: d.others.map((x, n) => (n === i - 1 ? { ...x, scenes } : x)) } : { ...d, scenes };
    state[i] = s;
    if (!signal.aborted) say({ design: d, state: [...state] });
  };
  say({ design: d, state: [...state] });
  await Promise.all([d as Version, ...d.others].map(async (v, i) => {
    try {
      const first = await round(one(d, v), o.brand, o.photos, signal, undefined, (x) => set(i, x, "start"));
      set(i, first, "drawn");
      set(i, await improve(first, o.brand, o.photos, 2, signal), "done");
    } catch (e) {
      if (signal.aborted) throw e;
      why = e;
      state[i] = "failed";
      say({ design: d, state: [...state] });
    }
  }));
  const [best, ...others] = [{ ...d, others: [] } as Version, ...d.others].filter((_, i) => state[i] !== "failed");
  if (!best) throw why;
  return { ...d, ...best, others };
}

/** The shape in which a free design exists, the wanted one first. */
export const artShape = (v: Version, wanted: Format): Format | null => (hasArt(v, wanted) ? wanted : ((Object.keys(SIZE) as Format[]).find((f) => hasArt(v, f)) ?? null));

/** The same design for another shape. */
export async function reshape(d: Design, format: Format, brand: Brand, signal?: AbortSignal): Promise<Design> {
  const to: Design = { ...d, format }, from = artShape(d, d.format);
  if (d.plain || !from || hasArt(d, format)) return to;
  const next = await round(to, brand, ready(), signal, { of: { ...d, format: from }, note: "The picture you see was made for another shape. Compose the same idea with the same colours, letters and motifs for the canvas given above; use its whole height and width." });
  return improve(next, brand, [], 1, signal);
}

/** A new free design for the words that are there. */
export async function redesign(d: Design, brand: Brand, own: PhotoRef[], signal?: AbortSignal): Promise<Design> {
  const bare: Design = { ...d, plain: false, idea: hasArt(d, d.format) ? `Not this once more, find another idea: ${d.idea ?? ""}` : d.idea, scenes: d.scenes.map((s) => ({ ...s, art: undefined })) };
  const first = await round(bare, brand, [...own, ...ready()], signal);
  return { ...(await improve(first, brand, ready(), 2, signal)), idea: d.idea };
}

/** Finds a place for words that are not in the picture yet. */
export const place = (d: Design, brand: Brand, signal?: AbortSignal) => improve(d, brand, [], 1, signal);

/** After a change or in a new language: repairs what no longer fits, if anything. */
export async function mend(d: Design, brand: Brand, before: number, signal?: AbortSignal): Promise<Design> {
  if (d.plain || !hasArt(d, d.format)) return d;
  return (await faults(d, brand)).length > before ? improve(d, brand, [], 1, signal) : d;
}
