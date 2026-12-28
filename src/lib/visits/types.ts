export type Q4 = [number, number, number, number];
export type P3 = [number, number, number];

/** One connected piece of a filmed home, in metres, y up, floor at 0. */
export interface PartResult {
  file: string;
  count: number;
  bytes: number;
  /** Turns the stored points upright. */
  turn: Q4;
  /** What the lens saw from top to bottom, in degrees. */
  fov: number;
  shape: number;
  /** The way that was walked: second of the film, place, look. */
  path: { t: number; p: P3; q: Q4; /** Name of its picture. */ f?: string }[];
  /** The straight view and the film's own lens (focal lengths, middle, bends), as shares of the picture. */
  lens?: { flat: [number, number, number, number]; film: number[] };
  /** Distances for each picture: across and down. */
  deep?: [number, number];
}
export interface Still { file: string; part: number; at: number }
export interface ScanResult { v: string; seconds: number; pictures: number; placed: number; parts: PartResult[]; stills: Still[]; poster: string; watch: string }

export type Quality = "quick" | "good" | "best";
export type ScanState = "uploading" | "waiting" | "working" | "ready" | "failed";
export interface Scan {
  id: string; name: string; size: number; got: number; quality: Quality; state: ScanState;
  step: string; progress: number; message: string; result: ScanResult | null;
  started_at: string | null; done_at: string | null; created_at: string;
}

/** A room of the walk: from one second of the film to another. */
export interface Room { id: string; name: string; note: string; scan: string; part: number; from: number; to: number; best: number; still: string }
/** A place where somebody stands and looks. */
export interface Spot { scan: string; part: number; p: P3; yaw: number; pitch: number }
/** A point on something in the home, with words about it. */
export interface Tag { id: string; scan: string; part: number; at: P3; from: Spot; title: string; text: string }

export interface HomeData {
  place?: string;
  price?: string;
  about?: string;
  facts?: { label: string; value: string }[];
  contact?: { name?: string; phone?: string; whatsapp?: string; email?: string };
  company?: string;
  /** A small picture, as a data address. */
  logo?: string;
  accent?: string;
  rooms?: Room[];
  tags?: Tag[];
  start?: Spot;
  /** True length divided by the length in the model. */
  scale?: number;
  hide?: { film?: boolean; measure?: boolean; ask?: boolean };
}
export type Purpose = "sale" | "client";
export interface Home {
  id: string; project_id: string | null; title: string; purpose: Purpose; data: HomeData; own_key: string;
  by_name: string; created_at: string; updated_at: string; scans: Scan[];
}
export interface HomeRow {
  id: string; project_id: string | null; title: string; purpose: Purpose; place: string | null; price: string | null; own_key: string; updated_at: string;
  scan: { id: string; state: ScanState; step: string; progress: number; poster: string | null; parts: number } | null;
  links: number; visits: number; seconds: number; now: number; open_notes: number;
}

export interface Link {
  id: string; key: string; for_name: string; for_phone: string; is_on: boolean; ends_at: string | null; by_name: string; created_at: string;
  visits: number; seconds: number; last_at: string | null; now: boolean; device: string | null; rooms: Record<string, number>;
}
export type NoteKind = "question" | "visit" | "like";
export interface Note {
  id: string; kind: NoteKind; text: string; room: string; place: Spot | null; on_day: string | null; answer: string; answered_by: string; at: string;
}
export interface OfficeNote extends Note { link_id: string; for_name: string; name: string; phone: string; done: boolean }

/** What the visitor's page gets. */
export interface OpenHome {
  title: string; purpose: Purpose; data: HomeData; scans: { id: string; result: ScanResult }[];
  for_name: string; own: boolean; notes: Note[];
}
/** What two screens tell each other on a walk together. */
export interface LiveWord { spot?: Spot; look?: string; bye?: boolean; came?: boolean; left?: boolean; by?: string; point?: { part: number; scan: string; at: P3 } }
