// Letters for every language of the studio. A browser loads a font only when a
// design in that language is open. The Anek family is drawn for all Indian
// scripts by one type studio, so all languages look alike in weight and size.
import {
  Akaya_Kanadaka, Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu, Anton,
  Baloo_2, Baloo_Bhai_2, Baloo_Bhaina_2, Baloo_Chettan_2, Baloo_Da_2, Baloo_Paaji_2, Baloo_Tamma_2, Baloo_Tammudu_2, Baloo_Thambi_2,
  Chilanka, Cinzel, Cormorant_Garamond, Dhurjati, Farsan, Galada, Great_Vibes, Kalam, Kavivanar,
  Noto_Serif_Bengali, Noto_Serif_Devanagari, Noto_Serif_Gujarati, Noto_Serif_Gurmukhi, Noto_Serif_Kannada, Noto_Serif_Malayalam, Noto_Serif_Oriya, Noto_Serif_Tamil, Noto_Serif_Telugu,
  Playfair_Display, Plus_Jakarta_Sans, Rozha_One, Suranna, Tiro_Bangla, Tiro_Gurmukhi, Tiro_Kannada, Tiro_Tamil,
} from "next/font/google";

const latin = Plus_Jakarta_Sans({ subsets: ["latin"], preload: false });
const latinSerif = Playfair_Display({ subsets: ["latin"], preload: false });
const kn = Anek_Kannada({ subsets: ["kannada", "latin"], axes: ["wdth"], preload: false });
const knSerif = Noto_Serif_Kannada({ subsets: ["kannada"], preload: false });
const deva = Anek_Devanagari({ subsets: ["devanagari", "latin"], axes: ["wdth"], preload: false });
const devaSerif = Noto_Serif_Devanagari({ subsets: ["devanagari"], preload: false });
const ta = Anek_Tamil({ subsets: ["tamil", "latin"], axes: ["wdth"], preload: false });
const taSerif = Noto_Serif_Tamil({ subsets: ["tamil"], preload: false });
const te = Anek_Telugu({ subsets: ["telugu", "latin"], axes: ["wdth"], preload: false });
const teSerif = Noto_Serif_Telugu({ subsets: ["telugu"], preload: false });
const ml = Anek_Malayalam({ subsets: ["malayalam", "latin"], axes: ["wdth"], preload: false });
const mlSerif = Noto_Serif_Malayalam({ subsets: ["malayalam"], preload: false });
const gu = Anek_Gujarati({ subsets: ["gujarati", "latin"], axes: ["wdth"], preload: false });
const guSerif = Noto_Serif_Gujarati({ subsets: ["gujarati"], preload: false });
const bn = Anek_Bangla({ subsets: ["bengali", "latin"], axes: ["wdth"], preload: false });
const bnSerif = Noto_Serif_Bengali({ subsets: ["bengali"], preload: false });
const pa = Anek_Gurmukhi({ subsets: ["gurmukhi", "latin"], axes: ["wdth"], preload: false });
const paSerif = Noto_Serif_Gurmukhi({ subsets: ["gurmukhi"], preload: false });
const or = Anek_Odia({ subsets: ["oriya", "latin"], axes: ["wdth"], preload: false });
const orSerif = Noto_Serif_Oriya({ subsets: ["oriya"], preload: false });

const poster = Anton({ weight: "400", subsets: ["latin"], preload: false });
const grand = Cinzel({ subsets: ["latin"], preload: false });
const elegant = Cormorant_Garamond({ subsets: ["latin"], preload: false });
const script = Great_Vibes({ weight: "400", subsets: ["latin"], preload: false });
const round = Baloo_2({ subsets: ["latin"], preload: false });
const rozha = Rozha_One({ weight: "400", subsets: ["devanagari"], preload: false });
const kalam = Kalam({ weight: "700", subsets: ["devanagari"], preload: false });
const devaRound = Baloo_2({ subsets: ["devanagari"], preload: false });
const knGrand = Tiro_Kannada({ weight: "400", subsets: ["kannada"], preload: false });
const knScript = Akaya_Kanadaka({ weight: "400", subsets: ["kannada"], preload: false });
const knRound = Baloo_Tamma_2({ subsets: ["kannada"], preload: false });
const taGrand = Tiro_Tamil({ weight: "400", subsets: ["tamil"], preload: false });
const taScript = Kavivanar({ weight: "400", subsets: ["tamil"], preload: false });
const taRound = Baloo_Thambi_2({ subsets: ["tamil"], preload: false });
const teGrand = Suranna({ weight: "400", subsets: ["telugu"], preload: false });
const teScript = Dhurjati({ weight: "400", subsets: ["telugu"], preload: false });
const teRound = Baloo_Tammudu_2({ subsets: ["telugu"], preload: false });
const mlScript = Chilanka({ weight: "400", subsets: ["malayalam"], preload: false });
const mlRound = Baloo_Chettan_2({ subsets: ["malayalam"], preload: false });
const guScript = Farsan({ weight: "400", subsets: ["gujarati"], preload: false });
const guRound = Baloo_Bhai_2({ subsets: ["gujarati"], preload: false });
const bnGrand = Tiro_Bangla({ weight: "400", subsets: ["bengali"], preload: false });
const bnScript = Galada({ weight: "400", subsets: ["bengali"], preload: false });
const bnRound = Baloo_Da_2({ subsets: ["bengali"], preload: false });
const paGrand = Tiro_Gurmukhi({ weight: "400", subsets: ["gurmukhi"], preload: false });
const paRound = Baloo_Paaji_2({ subsets: ["gurmukhi"], preload: false });
const orRound = Baloo_Bhaina_2({ subsets: ["oriya"], preload: false });

type Pair = [sans: { style: { fontFamily: string } }, serif: { style: { fontFamily: string } }];
const BY: Record<string, Pair> = {
  English: [latin, latinSerif], Kannada: [kn, knSerif], Hindi: [deva, devaSerif], Marathi: [deva, devaSerif], Tamil: [ta, taSerif], Telugu: [te, teSerif],
  Malayalam: [ml, mlSerif], Gujarati: [gu, guSerif], Bengali: [bn, bnSerif], Assamese: [bn, bnSerif], Punjabi: [pa, paSerif], Odia: [or, orSerif],
};

/** The font list for a language; English words inside use the matching Latin letters. */
export function family(language: string, serif: boolean): string {
  const [a, b] = BY[language] ?? BY.English;
  return `${(serif ? b : a).style.fontFamily}, ${(serif ? latinSerif : latin).style.fontFamily}`;
}

/** Waits until every letter of these texts can be drawn. */
export async function loadFonts(language: string, text: string): Promise<void> {
  await Promise.all([true, false].flatMap((serif) => [500, 700, 800].map((w) => document.fonts.load(`${w} 40px ${family(language, serif)}`, `${text}₹0123456789`))));
}

// ── letters of free designs ──

export const FACES = ["modern", "poster", "classic", "grand", "elegant", "script", "round"] as const;
export type Face = (typeof FACES)[number];
type Font = { style: { fontFamily: string } };
/** For each script: grand, script and round; what is missing falls back to the serif or the plain letters. */
const MORE: Record<string, [grand?: Font, script?: Font, round?: Font]> = {
  English: [grand, script, round], Kannada: [knGrand, knScript, knRound], Hindi: [rozha, kalam, devaRound], Marathi: [rozha, kalam, devaRound], Tamil: [taGrand, taScript, taRound], Telugu: [teGrand, teScript, teRound],
  Malayalam: [undefined, mlScript, mlRound], Gujarati: [undefined, guScript, guRound], Bengali: [bnGrand, bnScript, bnRound], Assamese: [bnGrand, bnScript, bnRound], Punjabi: [paGrand, undefined, paRound], Odia: [undefined, undefined, orRound],
};
/** Fonts that come in one weight only; the browser must not thicken them by itself. */
const SINGLE = new Set<Font>([poster, script, rozha, kalam, knGrand, knScript, taGrand, taScript, teGrand, teScript, mlScript, guScript, bnGrand, bnScript, paGrand]);

/** The canvas `font` for a face. Latin words keep a Latin font of the same character. */
export function faceFont(language: string, face: Face, latinOnly: boolean, size: number, weight: number): string {
  const lang = latinOnly || !BY[language] ? "English" : language, [sans, serif] = BY[lang], [g, s, r] = MORE[lang];
  const own = { modern: sans, poster: lang === "English" ? poster : sans, classic: serif, grand: g ?? serif, elegant: lang === "English" ? elegant : serif, script: s ?? serif, round: r ?? sans }[face];
  const latinFont = { modern: latin, poster: lang === "English" ? poster : sans, classic: latinSerif, grand, elegant, script, round }[face];
  const w = SINGLE.has(own) ? (own === kalam ? 700 : 400) : face === "poster" ? Math.max(700, weight) : face === "round" ? Math.max(400, weight) : weight;
  // the poster face of the Indian scripts is the narrow cut of the plain one
  return `${w} ${face === "poster" && lang !== "English" ? "condensed " : ""}${size}px ${own.style.fontFamily}, ${latinFont.style.fontFamily}, ${latin.style.fontFamily}`;
}
export async function loadFaces(language: string, faces: Face[], text: string): Promise<void> {
  await Promise.all([...new Set<Face>(["modern", ...faces])].flatMap((f) => [true, false].flatMap((l) => [400, 600, 800].map((w) => document.fonts.load(faceFont(language, f, l, 40, w), `${text}₹0123456789`)))));
}
