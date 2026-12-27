import { useQuery } from "@tanstack/react-query";
import { request } from "@/lib/api";
import type { Channel, Design, Drawing, Media, Music, Look, Move, PieceRow, Post, Style, Targets, Tone } from "./types";

const u = (p: string) => `/marketing/studio/${p}`;
const post = <T>(p: string, body: unknown, signal?: AbortSignal) => request<T>(u(p), { method: "POST", body, signal });

/** A scene in Claude's form; see `Scene` in the marketing service. */
export interface RawScene {
  photo: number; focus_x: number; focus_y: number; picture_prompt: string; kicker: string; headline: string; sub: string; points: string[];
  badge_big: string; badge_small: string; button: string; voice: string; movement: Move; seconds: number; meaning: string; drawings: Drawing[];
  more: string[]; layers: string[];
}
export interface RawVersion { name: string; idea: string; look: Look; tone: Tone; music: Music; style: Style; scenes: RawScene[] }
export interface RawPlan { brief: { purpose: string; occasion: string; effect: string; must: string[]; sender: string; summary: string }; title: string; versions: RawVersion[]; caption: string; caption_meaning: string; hashtags: string[]; alt_text: string; missing: string[] }
export interface RawChange { version: RawVersion; caption: string; caption_meaning: string; hashtags: string[]; changes: string[]; not_possible: string[]; hidden: string[] }
/** `thoughts`: the picture as Claude sees it, or what it criticised. */
export interface RawArt { thoughts: string; scenes: { layers: string[]; transition: string }[] }
export interface Review { ready: boolean; problems: { what: string; fix: string }[] }
export interface Idea { title: string; why: string; kind: "image" | "carousel" | "video"; wish: string }
export interface Ask {
  kind: string; format: string; language: string; wish: string;
  photos?: { media?: string; about?: string; jpeg?: string }[];
  now?: RawChange; scene?: number; pages?: string[]; words?: string; faults?: string; only?: number[];
}

export const studio = {
  media: () => request<Media[]>(u("media")),
  mediaInfo: (id: string) => request<Media>(u(`media/${id}`), { query: { info: true } }),
  file: (id: string, small = false) => request<Blob>(u(`media/${id}`), { query: { small: small || undefined }, blob: true }),
  addMedia: (f: { file: Blob; name: string; small?: Blob; width: number; height: number; seconds?: number; origin?: "upload" | "logo" | "made" }) => {
    const b = new FormData();
    b.append("file", f.file, f.name);
    if (f.small) b.append("small", f.small, "small.jpg");
    for (const k of ["width", "height", "seconds", "origin"] as const) if (f[k] !== undefined) b.append(k, String(f[k]));
    return request<Media>(u("media"), { method: "POST", form: b });
  },
  addSmall: (id: string, small: string, width: number, height: number) => post<Media>(`media/${id}/small`, { small, width, height }),
  deleteMedia: (id: string) => request<void>(u(`media/${id}`), { method: "DELETE" }),

  pieces: () => request<PieceRow[]>(u("pieces")),
  piece: (id: string) => request<Design & { name: string }>(u(`pieces/${id}`)),
  /** `v` changes with the design, so that no old picture comes from the cache. */
  cover: (id: string, v: string) => request<Blob>(u(`pieces/${id}/cover`), { query: { v }, blob: true }),
  save: (d: Design, cover: string) => post<void>("pieces", { id: d.id, name: d.title, kind: d.kind, data: d, cover }),
  deletePiece: (id: string) => request<void>(u(`pieces/${id}`), { method: "DELETE" }),

  plan: (a: Ask, signal?: AbortSignal) => post<RawPlan>("plan", a, signal),
  /** The free design; with `pages` Claude looks at them and improves it. */
  compose: (a: Ask, signal?: AbortSignal) => post<RawArt>("compose", a, signal),
  change: (a: Ask, signal?: AbortSignal) => post<RawChange>("change", a, signal),
  translate: (a: Ask, signal?: AbortSignal) => post<RawChange>("translate", a, signal),
  ideas: (a: Ask) => post<{ ideas: Idea[] }>("ideas", a),
  review: (a: Ask) => post<Review>("review", a),

  picture: (b: { prompt: string; format: string; base?: string }) => post<Media>("picture", b),
  clip: (b: { prompt: string; format: string; base?: string; seconds: number }) => post<Media>("clip", b),
  voice: (b: { text: string; language: string; speaker: string }) => post<{ id: string }>("voice", b),

  targets: () => request<Targets>(u("targets")),
  posts: () => request<Post[]>(u("posts")),
  post: (b: { piece: string; channel: Channel; form: Post["form"]; media: string[]; title: string; caption: string; alt_text: string; ai: boolean; at: string | null }) => post<{ id: string }>("posts", b),
  movePost: (id: string, at: string | null) => request<void>(u(`posts/${id}`), { method: "PATCH", body: { at } }),
  stopPost: (id: string) => request<void>(u(`posts/${id}`), { method: "DELETE" }),
};

export const sk = {
  media: ["marketing", "studio", "media"] as const,
  pieces: ["marketing", "studio", "pieces"] as const,
  posts: ["marketing", "studio", "posts"] as const,
  targets: ["marketing", "studio", "targets"] as const,
};
export const useMedia = () => useQuery({ queryKey: sk.media, queryFn: studio.media, refetchInterval: (q) => (q.state.data?.some((m) => m.status === "making") ? 4_000 : false) });
export const usePieces = () => useQuery({ queryKey: sk.pieces, queryFn: studio.pieces });
export const usePosts = () => useQuery({ queryKey: sk.posts, queryFn: studio.posts, refetchInterval: (q) => (q.state.data?.some((p) => p.status === "posting" || p.status === "waiting") ? 5_000 : 60_000) });
export const useTargets = () => useQuery({ queryKey: sk.targets, queryFn: studio.targets, staleTime: 60_000 });
