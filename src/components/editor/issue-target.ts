import type { FloorPlan, Issue } from "@/lib/types";
import type { ElementRef } from "@/lib/geometry";

/**
 * Resolve which plan element an analysis issue refers to.
 *
 * Heuristic (the contract only says `field` is a dotted path):
 *  1. Split `issue.field` on `.`, `[`, `]`, `:` and `/`; the first token equal to
 *     an element id wins (e.g. "walls.w12.thickness", "openings[o3]", "w12").
 *  2. Collection + numeric index, e.g. "walls.3" or "walls[3]" → the 4th wall.
 *  3. Otherwise scan `message` then `code` for any element id as a whole word.
 */
export function issueTarget(issue: Issue, plan: FloorPlan): ElementRef | null {
  const index = new Map<string, ElementRef>();
  for (const w of plan.walls) index.set(w.id, { kind: "wall", id: w.id });
  for (const o of plan.openings) index.set(o.id, { kind: "opening", id: o.id });
  for (const r of plan.rooms) index.set(r.id, { kind: "room", id: r.id });
  for (const c of plan.columns) index.set(c.id, { kind: "column", id: c.id });

  if (issue.field) {
    const tokens = issue.field.split(/[.[\]:/]+/).filter(Boolean);
    for (const t of tokens) {
      const hit = index.get(t);
      if (hit) return hit;
    }
    const collections = { walls: plan.walls, openings: plan.openings, rooms: plan.rooms, columns: plan.columns } as const;
    const kinds = { walls: "wall", openings: "opening", rooms: "room", columns: "column" } as const;
    for (let i = 0; i < tokens.length - 1; i++) {
      const key = tokens[i] as keyof typeof collections;
      if (key in collections && /^\d+$/.test(tokens[i + 1])) {
        const el = collections[key][Number(tokens[i + 1])];
        if (el) return { kind: kinds[key], id: el.id } as ElementRef;
      }
    }
  }
  for (const text of [issue.message, issue.code]) {
    if (!text) continue;
    for (const [id, ref] of index) {
      const re = new RegExp(`(^|[^\\w])${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w]|$)`);
      if (re.test(text)) return ref;
    }
  }
  return null;
}
