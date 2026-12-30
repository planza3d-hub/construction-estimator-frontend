// How warm a design is right now: how much the magazines write about what it
// is made of. Every figure comes from the trends service; without it the
// designs keep their order and no figure is shown.
import type { Heat, Pulse, TopicKind, TrendDesign } from "./types";

export interface Warm {
  design: TrendDesign;
  /** 0 to 100 among these designs; null without measurements. */
  score: number | null;
  /** Its topics, the most written about first. */
  why: Heat[];
}

/** Kinds that tell two designs apart; the room itself says nothing about a design. */
const WEIGHT: Record<TopicKind, number> = { colour: 1, material: 1, style: 0.8, element: 0.8, country: 0.35, room: 0 };

/** Strength of a topic among its kind, 0 to 1; a rising one counts up to a third more. */
export function strength(t: Heat, all: Heat[]): number {
  const top = Math.max(...all.filter((x) => x.kind === t.kind).map((x) => x.share), 0.1);
  const lift = t.change === null ? 0 : Math.max(-0.25, Math.min(0.35, t.change / 200));
  return Math.min(1, (t.share / top) * (1 + lift) + (t.change !== null && t.change > 20 ? 0.12 : 0));
}

export function ranked(designs: TrendDesign[], pulse: Pulse | undefined): Warm[] {
  const topics = pulse?.articles ? pulse.topics : [];
  if (!topics.length) return designs.map((design) => ({ design, score: null, why: [] }));
  const byId = new Map(topics.map((t) => [t.id, t]));
  const raw = designs.map((design) => {
    const mine = design.tags.flatMap((id) => byId.get(id) ?? []).filter((t) => WEIGHT[t.kind] > 0);
    // a floor has few topics; one strong word alone does not make it the first of all
    const weight = Math.max(mine.reduce((s, t) => s + WEIGHT[t.kind], 0), 3.2);
    return { design, why: [...mine].sort((a, b) => b.share - a.share), v: mine.reduce((s, t) => s + strength(t, topics) * WEIGHT[t.kind], 0) / weight };
  });
  const top = Math.max(...raw.map((r) => r.v), 0.01);
  return raw.map(({ design, why, v }) => ({ design, why, score: Math.round((v / top) * 100) })).sort((a, b) => b.score! - a.score!);
}

/** The strongest of each kind, so the first row is not five kitchens. */
export function leaders(list: Warm[], n: number): Warm[] {
  const seen = new Set<string>();
  const first = list.filter((w) => !seen.has(w.design.kind) && seen.add(w.design.kind));
  return [...first, ...list.filter((w) => !first.includes(w))].slice(0, n);
}

export const rising = (p: Pulse | undefined, kinds: TopicKind[], n: number): Heat[] =>
  (p?.topics ?? []).filter((t) => kinds.includes(t.kind) && t.change !== null && t.change > 0).sort((a, b) => b.change! - a.change!).slice(0, n);

export const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}%`;
