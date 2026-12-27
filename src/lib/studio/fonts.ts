// Letters for every language of the studio. A browser loads a font only when a
// design in that language is open. The Anek family is drawn for all Indian
// scripts by one type studio, so all languages look alike in weight and size.
import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu,
  Noto_Serif_Bengali, Noto_Serif_Devanagari, Noto_Serif_Gujarati, Noto_Serif_Gurmukhi, Noto_Serif_Kannada, Noto_Serif_Malayalam, Noto_Serif_Oriya, Noto_Serif_Tamil, Noto_Serif_Telugu,
  Playfair_Display, Plus_Jakarta_Sans,
} from "next/font/google";

const latin = Plus_Jakarta_Sans({ subsets: ["latin"], preload: false });
const latinSerif = Playfair_Display({ subsets: ["latin"], preload: false });
const kn = Anek_Kannada({ subsets: ["kannada"], preload: false });
const knSerif = Noto_Serif_Kannada({ subsets: ["kannada"], preload: false });
const deva = Anek_Devanagari({ subsets: ["devanagari"], preload: false });
const devaSerif = Noto_Serif_Devanagari({ subsets: ["devanagari"], preload: false });
const ta = Anek_Tamil({ subsets: ["tamil"], preload: false });
const taSerif = Noto_Serif_Tamil({ subsets: ["tamil"], preload: false });
const te = Anek_Telugu({ subsets: ["telugu"], preload: false });
const teSerif = Noto_Serif_Telugu({ subsets: ["telugu"], preload: false });
const ml = Anek_Malayalam({ subsets: ["malayalam"], preload: false });
const mlSerif = Noto_Serif_Malayalam({ subsets: ["malayalam"], preload: false });
const gu = Anek_Gujarati({ subsets: ["gujarati"], preload: false });
const guSerif = Noto_Serif_Gujarati({ subsets: ["gujarati"], preload: false });
const bn = Anek_Bangla({ subsets: ["bengali"], preload: false });
const bnSerif = Noto_Serif_Bengali({ subsets: ["bengali"], preload: false });
const pa = Anek_Gurmukhi({ subsets: ["gurmukhi"], preload: false });
const paSerif = Noto_Serif_Gurmukhi({ subsets: ["gurmukhi"], preload: false });
const or = Anek_Odia({ subsets: ["oriya"], preload: false });
const orSerif = Noto_Serif_Oriya({ subsets: ["oriya"], preload: false });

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
