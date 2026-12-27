// Between Claude's form of a design and ours, and the checks before posting.
import { PHOTOS } from "@/components/welcome/photos";
import { LANGUAGES } from "@/lib/marketing/words";
import type { RawChange, RawPlan, RawScene, RawVersion } from "./api";
import { photosOf, readLayers, writeLayers } from "./art";
import { photoKey, usesAi } from "./draw";
import { type Brand, type Design, type Format, type Kind, type Media, PLAIN, type PhotoRef, type Scene, type Version } from "./types";

export const STOCK = Object.values(PHOTOS);
export const stockAlt = (name: string) => STOCK.find((p) => p.name === name)?.alt ?? "";
/** What a photo is good for in a composition; Claude does not see all of them. */
const GOOD: Record<string, string> = {
  pool: "a wide, calm, deep blue evening SKY fills the upper 40 percent, the flat roof line lies at 0.4 of the height, warm windows, pool in front", villa: "night, lit house in the middle, dark trees, a little SKY above, pool in front",
  terrace: "night, almost black, golden windows, water reflections, dark SKY at the upper edge", frame: "daylight, pale blue SKY above, grey concrete storeys; the only photo of a building site",
  living: "bright, cream and white, calm wall on the left", dining: "bright, green garden behind glass, long wooden table", kitchen: "warm walnut, glowing marble wall", bedroom: "quiet greys, symmetrical", bath: "patterned tiles, warm", taupe: "calm walnut wall in the upper half, cream sofa",
  mauve: "warm lamps, tan leather", noir: "dark, dramatic, black marble", concrete: "light grey plaster wall, much empty space above", marble: "Indian home with pooja room, marble, light", stair: "seen from above, strong terracotta spiral, graphic",
};
export const stockUrl = (name: string, w: 960 | 2560) => `/welcome/4k/${name}-${w}.webp`;

export const newId = () => crypto.randomUUID();
export const refOf = (m: Media): PhotoRef => (m.origin === "ai" ? { media: m.id, ai: true } : { media: m.id });
/** The list Claude chooses from; it answers with a place in it. */
export const listed = (l: PhotoRef[]) => l.map((p) => ("media" in p ? { media: p.media } : { about: `${stockAlt(p.stock)}. ${GOOD[p.stock] ?? ""}` }));

const scene = (r: RawScene, photos: PhotoRef[], format: Format): Scene => ({
  id: newId(), photo: photos[r.photo] ?? null, clip: null, making: null, focus: { x: r.focus_x, y: r.focus_y }, prompt: r.picture_prompt, kicker: r.kicker, headline: r.headline, sub: r.sub,
  points: r.points, big: r.badge_big, small: r.badge_small, button: r.button, voice: r.voice, spoken: null, move: r.movement, seconds: Math.round(r.seconds * 10) / 10, meaning: r.meaning, drawings: r.drawings ?? [], more: r.more ?? [], ...(r.layers?.length && { art: { [format]: readLayers(r.layers, format, photos) } }),
});
const version = (r: RawVersion, photos: PhotoRef[], format: Format): Version => ({ name: r.name, idea: r.idea, look: r.look, tone: r.tone, music: r.music, style: r.style ?? PLAIN, scenes: r.scenes.map((s) => scene(s, photos, format)) });

export function fromPlan(p: RawPlan, o: { kind: Kind; format: Format; language: string; wish: string; photos: PhotoRef[]; speaker: string }): Design {
  const [first, ...others] = p.versions.map((v) => version(v, o.photos, o.format));
  if (o.kind === "image") [first, ...others].forEach((v) => { v.scenes = v.scenes.slice(0, 1); });
  return {
    ...first, id: newId(), title: p.title || "New design", kind: o.kind, format: o.format, language: o.language, others: o.kind === "image" ? others : [],
    caption: p.caption, captionMeaning: p.caption_meaning, hashtags: p.hashtags.map((h) => h.replace(/[#\s]/g, "")).filter(Boolean), alt: p.alt_text, missing: p.missing,
    wish: o.wish, speaker: o.speaker, show: { phone: true, website: true, rera: true }, sender: p.brief.sender || undefined, understood: p.brief.summary,
  };
}

/** The open design for Claude, with the photos it may use. */
export function toRaw(d: Design, more: PhotoRef[]): { now: RawChange; photos: PhotoRef[] } {
  const photos: PhotoRef[] = [], keys = new Set<string>();
  for (const p of [...d.scenes.map((s) => s.photo), ...(d.plain ? [] : d.scenes.flatMap(photosOf)), ...more]) if (p && !keys.has(photoKey(p)) && photos.length < 24) { keys.add(photoKey(p)); photos.push(p); }
  const at = (p: PhotoRef | null) => (p ? photos.findIndex((x) => photoKey(x) === photoKey(p)) : -1);
  const scenes = d.scenes.map((s): RawScene => ({
    photo: at(s.photo), focus_x: s.focus.x, focus_y: s.focus.y, picture_prompt: s.prompt, kicker: s.kicker, headline: s.headline, sub: s.sub, points: s.points,
    badge_big: s.big, badge_small: s.small, button: s.button, voice: s.voice, movement: s.move, seconds: s.seconds, meaning: s.meaning, drawings: s.drawings ?? [], more: s.more ?? [], layers: writeLayers((!d.plain && s.art?.[d.format]) || [], at),
  }));
  return { now: { version: { name: d.name, idea: d.idea ?? "", look: d.look, tone: d.tone, music: d.music, style: d.style ?? PLAIN, scenes }, caption: d.caption, caption_meaning: d.captionMeaning, hashtags: d.hashtags, changes: [], not_possible: [], hidden: (["phone", "website", "rera"] as const).filter((k) => !d.show[k]) }, photos };
}

/** Takes over a change; what a scene had that Claude does not know stays with it. */
export function applyChange(d: Design, r: RawChange, photos: PhotoRef[], wish: string, language = d.language): Design {
  const v = version(r.version, photos, d.format), free = [...d.scenes];
  const take = (s: Scene, i: number) => {
    const same = (o: Scene) => o.headline === s.headline && o.sub === s.sub && o.voice === s.voice;
    let k = free.findIndex(same);
    if (k < 0 && v.scenes.length === d.scenes.length) k = free.findIndex((o) => o.id === d.scenes[i].id);
    return k < 0 ? null : free.splice(k, 1)[0];
  };
  const scenes = v.scenes.map((s, i) => {
    const old = take(s, i);
    if (!old) return s;
    // the same layers fit the other shapes as before; changed ones are arranged anew for a shape when it is needed
    const lines = JSON.stringify(s.art?.[d.format]), art = !lines || lines === JSON.stringify(old.art?.[d.format]) ? old.art : s.art;
    const kept = old.photo && s.photo && photoKey(old.photo) === photoKey(s.photo);
    return { ...s, id: old.id, art, transition: old.transition, clip: kept || (!old.photo && !s.photo) ? old.clip : null, making: old.making, spoken: old.spoken?.text === s.voice ? old.spoken : null };
  });
  return {
    ...d, ...v, name: d.name, scenes: d.kind === "image" ? scenes.slice(0, 1) : scenes, language, show: { phone: !r.hidden.includes("phone"), website: !r.hidden.includes("website"), rera: !r.hidden.includes("rera") }, caption: r.caption, captionMeaning: r.caption_meaning,
    hashtags: r.hashtags.map((h) => h.replace(/[#\s]/g, "")).filter(Boolean), wish: wish ? `${d.wish}\n${wish}`.slice(-1900) : d.wish,
  };
}

export const sceneWords = (s: Scene) => [s.kicker, s.headline, s.sub, ...s.points, s.big, s.small, s.button, ...(s.more ?? [])].filter(Boolean);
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
  // every number has to come from the user or the company; this year and the next are known to all
  const year = new Date().getFullYear(), known = new Set(numbers(`${d.wish} ${facts} ${year} ${year + 1}`));
  const strange = new Map<string, number | undefined>();
  const look = (t: string, i?: number) => { for (const n of numbers(t)) if (!known.has(n) && !(Number(n) <= 10 && Number.isInteger(Number(n)))) strange.set(n, strange.get(n) ?? i); };
  d.scenes.forEach((s, i) => [...sceneWords(s), d.kind === "video" ? s.voice : ""].forEach((t) => look(t, i)));
  look(d.caption);
  for (const [n, i] of strange) out.push({ level: "look", text: `Is the number ${n} right${i === undefined ? " (in the text of the post)" : where(i)}? You did not mention it.`, scene: i });
  const script = SCRIPT[d.language];
  if (script) d.scenes.forEach((s, i) => { if (s.headline && !script.test(s.headline)) out.push({ level: "look", text: `The headline is not in ${d.language} letters${where(i)}.`, scene: i }); });
  if (/\[[^\]]+\]/.test([...d.scenes.flatMap((s) => [...sceneWords(s), s.voice]), d.caption].join(" "))) out.push({ level: "stop", text: "A place in [brackets] is still to be filled in." });
  if (!brand.company && !d.sender) out.push({ level: "look", text: "Your company name is missing. Add it under Your brand." });
  if (!d.sender && !(d.show.phone && brand.phone) && !(d.show.website && brand.website)) out.push({ level: "look", text: "No phone number or website is shown, so customers cannot reach you." });
  if (!brand.rera && !d.sender) out.push({ level: "look", text: "If this advertises flats, plots or villas for sale, the law asks for your RERA number. Add it under Your brand." });
  if (d.scenes.some((s) => [d.plain || !s.art ? s.photo : null, ...(d.plain ? [] : photosOf(s))].some((p) => p && "stock" in p))) out.push({ level: "look", text: "A ready-made photo is used. Do not present it as your own project." });
  if (usesAi(d)) out.push({ level: "look", text: "AI pictures or voices carry a visible label, as India's IT rules ask." });
  if (d.kind === "video" && d.scenes.some((s) => s.spoken && s.spoken.text !== s.voice.trim())) out.push({ level: "stop", text: "The spoken text was changed after the voice was made. Make the voice again." });
  return out;
}

export const languageOptions = LANGUAGES.map((l) => ({ value: l.name, label: l.name }));
