import type { Company, CoverStyle, FootStyle, HeadStyle, LookKey, Page } from "./types";

export const FONTS = ["Calibri", "Arial", "Segoe UI", "Verdana", "Trebuchet MS", "Tahoma", "Cambria", "Georgia", "Times New Roman", "Garamond", "Palatino Linotype", "Book Antiqua", "Courier New", "Nirmala UI"];
const REST: Record<string, string> = { Cambria: "Georgia, serif", Georgia: "serif", "Times New Roman": "serif", Garamond: "Georgia, serif", "Palatino Linotype": "Georgia, serif", "Book Antiqua": "Georgia, serif", "Courier New": "monospace" };
/** Kannada, Hindi and the others come from Nirmala UI on Windows, Noto elsewhere. */
export const stack = (f: string) => `"${f}", ${f === "Calibri" ? "Carlito, " : ""}"Nirmala UI", "Noto Sans", ${REST[f] ?? "Arial, sans-serif"}`;

export const LOOKS: Record<LookKey, { name: string; about: string; accent: string; font: string; headFont: string; head: HeadStyle; foot: FootStyle; table: "lines" | "grid" | "stripes" | "clean" }> = {
  site: { name: "Site", about: "Ink and yellow, for builders", accent: "#e0a800", font: "Calibri", headFont: "Arial", head: "band", foot: "line", table: "lines" },
  classic: { name: "Classic", about: "Serif, for agreements", accent: "#7a1f2b", font: "Cambria", headFont: "Cambria", head: "centre", foot: "simple", table: "grid" },
  blueprint: { name: "Blueprint", about: "Technical blue", accent: "#1f5fbf", font: "Segoe UI", headFont: "Segoe UI", head: "side", foot: "line", table: "stripes" },
  slate: { name: "Slate", about: "Quiet and modern", accent: "#475569", font: "Segoe UI", headFont: "Segoe UI", head: "line", foot: "simple", table: "clean" },
  terracotta: { name: "Terracotta", about: "Warm, for homes", accent: "#b5532b", font: "Georgia", headFont: "Georgia", head: "corner", foot: "line", table: "lines" },
  forest: { name: "Forest", about: "Deep green", accent: "#1f6b4a", font: "Calibri", headFont: "Trebuchet MS", head: "band", foot: "band", table: "stripes" },
  royal: { name: "Royal", about: "Navy with gold lines", accent: "#23366f", font: "Garamond", headFont: "Garamond", head: "boxed", foot: "band", table: "lines" },
  plain: { name: "Plain", about: "Black on white, like a typed page", accent: "#222222", font: "Times New Roman", headFont: "Times New Roman", head: "line", foot: "simple", table: "grid" },
};
export const HEADS: Record<HeadStyle, string> = { band: "Colour band", side: "Logo and details", centre: "Centred", line: "Slim line", corner: "Corner shape", boxed: "Framed", picture: "Your own picture", none: "None" };
export const FOOTS: Record<FootStyle, string> = { line: "Line", band: "Colour band", simple: "Simple", picture: "Your own picture", none: "None" };
export const COVERS: Record<CoverStyle, string> = { photo: "Full photo", split: "Photo and text", block: "Colour block", frame: "Quiet frame" };
/** Photos that come with the software (Unsplash licence), also on the public page. */
export const SIZES: Record<Page["size"], [number, number]> = { A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };
export const MARGINS: { name: string; m: Page["margin"] }[] = [
  { name: "Normal", m: { t: 16, r: 18, b: 16, l: 18 } },
  { name: "Narrow", m: { t: 10, r: 11, b: 11, l: 11 } },
  { name: "Wide", m: { t: 24, r: 28, b: 22, l: 28 } },
  { name: "Space to bind", m: { t: 16, r: 15, b: 16, l: 30 } },
];

export function newPage(c: Company | null, look?: LookKey, over: Partial<Page> = {}): Page {
  const key = look ?? c?.look ?? "site";
  const l = LOOKS[key];
  const own = !look || look === c?.look;
  return {
    size: "A4", wide: false, margin: { ...MARGINS[0].m }, look: key, accent: (own && c?.accent) || l.accent, font: l.font, headFont: l.headFont, text: 10.5, line: 1.4,
    head: { style: (own && c?.head) || l.head, first: false }, foot: { style: (own && c?.foot) || l.foot, text: c?.foot_text ?? "", pages: true }, mark: "", border: false, cover: null, ...over,
  };
}
/** Black or white, whichever can be read on the colour. */
export function onColour(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] > 0.3 ? "#14181c" : "#ffffff";
}
export function pageVars(p: Page): Record<string, string> {
  return { "--accent": p.accent, "--on-accent": onColour(p.accent), "--body": stack(p.font), "--heads": stack(p.headFont), "--size": `${p.text}pt`, "--lead": String(p.line) };
}
export const paper = (p: Page) => { const [w, h] = SIZES[p.size]; return p.wide ? { w: h, h: w } : { w, h }; };
