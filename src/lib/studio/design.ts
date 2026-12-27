// Between Claude's form of a design and ours, and the checks before posting.
import { PHOTOS } from "@/components/welcome/photos";
import { LANGUAGES } from "@/lib/marketing/words";
import type { RawChange, RawPlan, RawScene, RawVersion } from "./api";
import { photoKey, usesAi } from "./draw";
import { type Brand, type Design, type Format, type Kind, type Media, PLAIN, type PhotoRef, type Scene, type Version } from "./types";

export const STOCK = Object.values(PHOTOS);
export const stockAlt = (name: string) => STOCK.find((p) => p.name === name)?.alt ?? "";
export const stockUrl = (name: string, w: 960 | 2560) => `/welcome/4k/${name}-${w}.webp`;

export const newId = () => crypto.randomUUID();
export const refOf = (m: Media): PhotoRef => (m.origin === "ai" ? { media: m.id, ai: true } : { media: m.id });
/** The list Claude chooses from; it answers with a place in it. */
export const listed = (l: PhotoRef[]) => l.map((p) => ("media" in p ? { media: p.media } : { about: stockAlt(p.stock) }));

const scene = (r: RawScene, photos: PhotoRef[]): Scene => ({
  id: newId(), photo: photos[r.photo] ?? null, clip: null, making: null, focus: { x: r.focus_x, y: r.focus_y }, prompt: r.picture_prompt, kicker: r.kicker, headline: r.headline, sub: r.sub,
  points: r.points, big: r.badge_big, small: r.badge_small, button: r.button, voice: r.voice, spoken: null, move: r.movement, seconds: Math.round(r.seconds * 10) / 10, meaning: r.meaning, drawings: r.drawings ?? [],
});
const version = (r: RawVersion, photos: PhotoRef[]): Version => ({ name: r.name, look: r.look, tone: r.tone, music: r.music, style: r.style ?? PLAIN, scenes: r.scenes.map((s) => scene(s, photos)) });

export function fromPlan(p: RawPlan, o: { kind: Kind; format: Format; language: string; wish: string; photos: PhotoRef[]; speaker: string }): Design {
  const [first, ...others] = p.versions.map((v) => version(v, o.photos));
  if (o.kind === "image") [first, ...others].forEach((v) => { v.scenes = v.scenes.slice(0, 1); });
  return {
    ...first, id: newId(), title: p.title || "New design", kind: o.kind, format: o.format, language: o.language, others: o.kind === "image" ? others : [],
    caption: p.caption, captionMeaning: p.caption_meaning, hashtags: p.hashtags.map((h) => h.replace(/[#\s]/g, "")).filter(Boolean), alt: p.alt_text, missing: p.missing,
    wish: o.wish, speaker: o.speaker, show: { phone: true, website: true, rera: true },
  };
}

/** The open design for Claude, with the photos it may use. */
export function toRaw(d: Design, more: PhotoRef[]): { now: RawChange; photos: PhotoRef[] } {
  const photos: PhotoRef[] = [], keys = new Set<string>();
  for (const p of [...d.scenes.map((s) => s.photo), ...more]) if (p && !keys.has(photoKey(p)) && photos.length < 24) { keys.add(photoKey(p)); photos.push(p); }
  const at = (p: PhotoRef | null) => (p ? photos.findIndex((x) => photoKey(x) === photoKey(p)) : -1);
  const scenes = d.scenes.map((s): RawScene => ({
    photo: at(s.photo), focus_x: s.focus.x, focus_y: s.focus.y, picture_prompt: s.prompt, kicker: s.kicker, headline: s.headline, sub: s.sub, points: s.points,
    badge_big: s.big, badge_small: s.small, button: s.button, voice: s.voice, movement: s.move, seconds: s.seconds, meaning: s.meaning, drawings: s.drawings ?? [],
  }));
  return { now: { version: { name: d.name, look: d.look, tone: d.tone, music: d.music, style: d.style ?? PLAIN, scenes }, caption: d.caption, caption_meaning: d.captionMeaning, hashtags: d.hashtags, changes: [], not_possible: [] }, photos };
}

/** Takes over a change; what a scene had that Claude does not know stays with it. */
export function applyChange(d: Design, r: RawChange, photos: PhotoRef[], wish: string, language = d.language): Design {
  const v = version(r.version, photos), free = [...d.scenes];
  const take = (s: Scene, i: number) => {
    const same = (o: Scene) => o.headline === s.headline && o.sub === s.sub && o.voice === s.voice;
    let k = free.findIndex(same);
    if (k < 0 && v.scenes.length === d.scenes.length) k = free.findIndex((o) => o.id === d.scenes[i].id);
    return k < 0 ? null : free.splice(k, 1)[0];
  };
  const scenes = v.scenes.map((s, i) => {
    const old = take(s, i);
    if (!old) return s;
    const kept = old.photo && s.photo && photoKey(old.photo) === photoKey(s.photo);
    return { ...s, id: old.id, clip: kept || (!old.photo && !s.photo) ? old.clip : null, making: old.making, spoken: old.spoken?.text === s.voice ? old.spoken : null };
  });
  return {
    ...d, ...v, name: d.name, scenes: d.kind === "image" ? scenes.slice(0, 1) : scenes, language, caption: r.caption, captionMeaning: r.caption_meaning,
    hashtags: r.hashtags.map((h) => h.replace(/[#\s]/g, "")).filter(Boolean), wish: wish ? `${d.wish}\n${wish}`.slice(-1900) : d.wish,
  };
}

export const sceneWords = (s: Scene) => [s.kicker, s.headline, s.sub, ...s.points, s.big, s.small, s.button].filter(Boolean);
export const captionText = (d: Design) => [d.caption, d.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");

// ── checks ──

/** Digits of any Indian script as 0-9. */
const plain = (t: string) => t.replace(/\p{Nd}/gu, (c) => {
  let zero = c.codePointAt(0)!;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && c.codePointAt(0)! - zero < 9) zero--;
  return String((c.codePointAt(0)! - zero) % 10);
});
const numbers = (t: string) => (plain(t).match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));

const SCRIPT: Record<string, RegExp> = {
  Kannada: /\p{Script=Kannada}/u, Hindi: /\p{Script=Devanagari}/u, Marathi: /\p{Script=Devanagari}/u, Tamil: /\p{Script=Tamil}/u, Telugu: /\p{Script=Telugu}/u, Malayalam: /\p{Script=Malayalam}/u,
  Gujarati: /\p{Script=Gujarati}/u, Bengali: /\p{Script=Bengali}/u, Assamese: /\p{Script=Bengali}/u, Punjabi: /\p{Script=Gurmukhi}/u, Odia: /\p{Script=Oriya}/u,
};

export interface Finding { level: "stop" | "look"; text: string; scene?: number }

/** What can be checked without asking anybody. `tooLong`: scenes whose words did not fit. */
export function findings(d: Design, brand: Brand, facts: string, tooLong: number[]): Finding[] {
  const out: Finding[] = [];
  const where = (i: number) => (d.scenes.length > 1 ? ` (${d.kind === "video" ? "scene" : "page"} ${i + 1})` : "");
  for (const i of tooLong) out.push({ level: "stop", text: `There are too many words for this look${where(i)}. Shorten them or choose another look.`, scene: i });
  // every number has to come from the user or the company
  const known = new Set(numbers(`${d.wish} ${facts}`));
  const strange = new Map<string, number | undefined>();
  const look = (t: string, i?: number) => { for (const n of numbers(t)) if (!known.has(n) && !(Number(n) <= 10 && Number.isInteger(Number(n)))) strange.set(n, strange.get(n) ?? i); };
  d.scenes.forEach((s, i) => [...sceneWords(s), d.kind === "video" ? s.voice : ""].forEach((t) => look(t, i)));
  look(d.caption);
  for (const [n, i] of strange) out.push({ level: "look", text: `Is the number ${n} right${i === undefined ? " (in the text of the post)" : where(i)}? You did not mention it.`, scene: i });
  const script = SCRIPT[d.language];
  if (script) d.scenes.forEach((s, i) => { if (s.headline && !script.test(s.headline)) out.push({ level: "look", text: `The headline is not in ${d.language} letters${where(i)}.`, scene: i }); });
  if (/\[[^\]]+\]/.test([...d.scenes.flatMap((s) => [...sceneWords(s), s.voice]), d.caption].join(" "))) out.push({ level: "stop", text: "A place in [brackets] is still to be filled in." });
  if (!brand.company) out.push({ level: "look", text: "Your company name is missing. Add it under Your brand." });
  if (!(d.show.phone && brand.phone) && !(d.show.website && brand.website)) out.push({ level: "look", text: "No phone number or website is shown, so customers cannot reach you." });
  if (!brand.rera) out.push({ level: "look", text: "If this advertises flats, plots or villas for sale, the law asks for your RERA number. Add it under Your brand." });
  if (d.scenes.some((s) => s.photo && "stock" in s.photo)) out.push({ level: "look", text: "A ready-made photo is used. Do not present it as your own project." });
  if (usesAi(d)) out.push({ level: "look", text: "AI pictures or voices carry a visible label, as India's IT rules ask." });
  if (d.kind === "video" && d.scenes.some((s) => s.spoken && s.spoken.text !== s.voice.trim())) out.push({ level: "stop", text: "The spoken text was changed after the voice was made. Make the voice again." });
  return out;
}

export const languageOptions = LANGUAGES.map((l) => ({ value: l.name, label: l.name }));
