// The trends page: what design magazines write about this week and month, and
// designs of our own that answer it. Topic ids are shared with the backend
// (backend/services/trends-service/src/topics.rs).
import type { CustomPart, RoomDesign } from "@/lib/types";

export type TopicKind = "colour" | "material" | "style" | "element" | "room" | "country";

export interface Article {
  source: string;
  title: string;
  link: string;
  published: string;
  topics: string[];
}

/** One topic as measured by the trends service. */
export interface Heat {
  id: string;
  name: string;
  kind: TopicKind;
  articles: number;
  publications: number;
  /** Articles about it in 100. */
  share: number;
  /** Percent more or less than in the time before; null while too little is known. */
  change: number | null;
  line: (number | null)[];
  latest: Article[];
}

export interface PulseSource {
  name: string;
  site: string;
  ok: boolean;
  read_at: string | null;
  articles: number;
}

export interface Pulse {
  read_at: string | null;
  reading: boolean;
  days: number;
  articles: number;
  topics: Heat[];
  sources: PulseSource[];
}

export type Days = 7 | 30;

export type TrendKind = "kitchen" | "tv" | "wardrobe" | "pooja" | "bath" | "front" | "floor" | "ceiling" | "paint";
/** Where a floor, ceiling or paint is shown; also the rooms it is meant for. */
export type Place = "living" | "bedroom" | "kitchen" | "pooja" | "bath" | "utility" | "balcony" | "parking";
export type CountryCode = "IT" | "JP" | "IN" | "DK" | "GB" | "FR" | "US" | "AE" | "MA" | "MX" | "BR" | "AU";

export type Recipe = Omit<RoomDesign, "room_id">;

/** Stands where the `at` piece of the room would stand (pooja unit, basin, shower ...). */
export interface Piece {
  at: string;
  name: string;
  mount?: "floor" | "wall";
  parts: CustomPart[];
}

interface Base {
  id: string;
  country: CountryCode;
  name: string;
  /** What makes it, in one sentence. */
  about: string;
  /** Topic ids: its place in the ranking follows from how much they are written about. */
  tags: string[];
}
export interface RoomTrend extends Base {
  kind: Exclude<TrendKind, "front">;
  recipe: Recipe;
  /** Room it is shown in; the kind's own room when left out. */
  place?: Place;
  /** Only this part of the recipe is the design; a customer's room keeps the rest. */
  part?: "floor" | "ceiling" | "wall";
  /** What a buyer asks: size, finish, care. */
  facts?: [string, string][];
  /** Pieces of our own in the places where this kind of room has its usual ones. */
  pieces?: Piece[];
}
export interface FrontTrend extends Base {
  kind: "front";
  /** Id of a front look (lib/design/front-looks.ts). */
  look: string;
}
export type TrendDesign = RoomTrend | FrontTrend;
