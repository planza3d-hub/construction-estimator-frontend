// A design as it is kept (table mkt_pieces) and as Claude reads and writes it.
export type Kind = "image" | "carousel" | "video";
export type Format = "square" | "portrait" | "story" | "wide";
export type Look = "horizon" | "panel" | "arch" | "offer" | "festive" | "blueprint" | "card" | "bold";
export type Tone = "brand" | "ink" | "cream" | "terracotta" | "forest" | "royal" | "maroon" | "sand";
export type Music = "none" | "calm" | "bright" | "festive";
export type Move = "closer" | "away" | "left" | "right" | "up";
export type Channel = "facebook" | "instagram" | "youtube";

export type PhotoRef = { media: string; ai?: boolean } | { stock: string };

/** An ornament made of SVG paths in a box from 0 to 100; place and size are parts of the picture. */
export interface Drawing { name: string; x: number; y: number; size: number; angle: number; shapes: { path: string; fill: string; line: string; width: number }[] }
export interface Style { letters: "auto" | "modern" | "classic"; headline_size: number; ground: string; accent: string }
export const PLAIN: Style = { letters: "auto", headline_size: 1, ground: "", accent: "" };

export interface Scene {
  id: string;
  photo: PhotoRef | null;
  /** A film clip that plays instead of the photo. */
  clip?: { media: string; ai: boolean } | null;
  /** The AI photo or clip that is still being made for this scene. */
  making?: string | null;
  focus: { x: number; y: number };
  prompt: string;
  kicker: string;
  headline: string;
  sub: string;
  points: string[];
  big: string;
  small: string;
  button: string;
  voice: string;
  /** The recorded voice; old once its text or speaker differs from the scene's. */
  spoken?: { id: string; text: string; speaker: string } | null;
  move: Move;
  seconds: number;
  /** English meaning of the words. */
  meaning: string;
  drawings?: Drawing[];
}

export interface Version {
  name: string;
  look: Look;
  tone: Tone;
  music: Music;
  style?: Style;
  scenes: Scene[];
}

export interface Design extends Version {
  id: string;
  title: string;
  kind: Kind;
  format: Format;
  language: string;
  /** The other suggestions, to switch to. */
  others: Version[];
  caption: string;
  captionMeaning: string;
  hashtags: string[];
  alt: string;
  missing: string[];
  /** All requests of the user: the source of every fact. */
  wish: string;
  speaker: string;
  show: { phone: boolean; website: boolean; rera: boolean };
}

export interface Media {
  id: string;
  kind: "image" | "video" | "audio";
  origin: "upload" | "logo" | "ai" | "made";
  name: string;
  width: number;
  height: number;
  seconds: number | null;
  status: "making" | "ready" | "failed";
  error: string | null;
  prompt: string | null;
  created_at: string;
}

export interface PieceRow {
  id: string;
  name: string;
  kind: Kind;
  language: string;
  format: Format;
  created_by: string | null;
  updated_at: string;
  posted: number;
}

export interface Targets {
  facebook: string | null;
  instagram: string | null;
  instagram_note?: string;
  youtube: string | null;
  /** The server has an internet address from which Instagram can fetch photos. */
  public: boolean;
  writer: boolean;
  pictures: boolean;
  voice: boolean;
  speakers: string[];
}

export interface Post {
  id: string;
  piece_id: string | null;
  name: string | null;
  channel: Channel;
  form: "text" | "photo" | "carousel" | "story" | "video";
  title: string;
  caption: string;
  due_at: string;
  status: "waiting" | "posting" | "posted" | "failed" | "unsure";
  error: string | null;
  link: string | null;
  created_by: string | null;
  posted_at: string | null;
}

export interface Brand {
  company: string;
  phone: string;
  website: string;
  rera: string;
  color: string;
  accent: string;
  logo: string | null;
}

export const SIZE: Record<Format, [number, number]> = { square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920], wide: [1200, 630] };
export const FORMATS: { value: Format; label: string; hint: string }[] = [
  { value: "portrait", label: "Tall post 4:5", hint: "Instagram and Facebook, fills most of the screen" },
  { value: "square", label: "Square 1:1", hint: "Works everywhere, also WhatsApp" },
  { value: "story", label: "Story and Reel 9:16", hint: "Full screen of a phone" },
  { value: "wide", label: "Wide", hint: "Facebook and LinkedIn links" },
];
export const LOOKS: { value: Look; label: string }[] = [
  { value: "horizon", label: "Full photo" }, { value: "panel", label: "Photo and colour" }, { value: "arch", label: "Elegant arch" }, { value: "offer", label: "Offer" },
  { value: "festive", label: "Festival" }, { value: "blueprint", label: "Blueprint" }, { value: "card", label: "Card" }, { value: "bold", label: "Big words" },
];
export const TONES: Tone[] = ["brand", "ink", "cream", "terracotta", "forest", "royal", "maroon", "sand"];
export const MUSIC: { value: Music; label: string }[] = [{ value: "calm", label: "Calm" }, { value: "bright", label: "Bright" }, { value: "festive", label: "Festive" }, { value: "none", label: "No music" }];
export const KIND: Record<Kind, string> = { image: "Picture", carousel: "Carousel", video: "Video" };
export const CHANNEL: Record<Channel, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube" };
