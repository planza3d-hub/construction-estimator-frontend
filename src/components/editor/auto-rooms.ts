// Rooms follow the walls by themselves: nobody has to press "Detect rooms"
// before the 3D view, the walkthrough and the room designs work.
import { catalogItem } from "@/lib/design/catalog";
import { pointInPolygon, polygonCentroid } from "@/lib/geometry";
import type { FloorPlan, Room } from "@/lib/types";
import type { Recipe } from "./editor-reducer";

/** Changes when the walls change, not when something else on the plan does. */
export const wallsKey = (p: FloorPlan) =>
  p.walls.map((w) => [w.id, w.start.x, w.start.y, w.end.x, w.end.y, w.thickness].join()).join(";");

/** Changes when furniture is added, removed or moved. */
export const itemsKey = (p: FloorPlan) => (p.objects ?? []).map((o) => `${o.item},${o.x},${o.y}`).join(";");

const unnamed = (r: Room) => r.kind === "other" && /^Room \d+$/.test(r.name);

/**
 * The plan with the rooms found from its walls, or the plan as it is when that
 * would lose a room somebody named or designed (two of them joined, say): then
 * the user decides with "Detect rooms".
 */
export function withFoundRooms(found: Room[]): Recipe {
  return (p) => {
    const ids = new Set(found.map((r) => r.id));
    const mine = p.rooms.filter((r) => !ids.has(r.id) && (!unnamed(r) || p.designs?.some((d) => d.room_id === r.id)));
    if (mine.some((r) => r.polygon.length < 3 || found.some((f) => pointInPolygon(polygonCentroid(r.polygon), f.polygon)))) return p;
    // a room without closed walls around it (yet) stays as it was drawn
    const rooms = [...found, ...mine];
    if (JSON.stringify(rooms) === JSON.stringify(p.rooms)) return p;
    return { ...p, rooms };
  };
}

const USES: { kind: Room["kind"]; name: string; items: RegExp }[] = [
  { kind: "toilet", name: "Bathroom", items: /^(wc|wc-indian|shower|bathtub)$/ },
  { kind: "living", name: "Living room", items: /^(sofa-.*|tv-unit)$/ },
  { kind: "bedroom", name: "Bedroom", items: /^bed-/ },
  { kind: "kitchen", name: "Kitchen", items: /^(hob|counter|counter-l|island|sink)$/ },
  { kind: "dining", name: "Dining room", items: /^dining-/ },
  { kind: "study", name: "Study", items: /^(study-desk|office-desk)$/ },
];

/** Names rooms nobody named yet after the furniture that stands in them. */
export const nameByFurniture: Recipe = (p) => {
  if (!p.rooms.some(unnamed)) return p;
  const taken = new Set(p.rooms.map((r) => r.name));
  let changed = false;
  const rooms = p.rooms.map((r) => {
    if (!unnamed(r) || r.polygon.length < 3) return r;
    const items = (p.objects ?? []).filter((o) => catalogItem(o.item) && pointInPolygon(o, r.polygon)).map((o) => o.item);
    const has = (kind: string) => items.some((i) => USES.find((u) => u.kind === kind)!.items.test(i));
    // a sofa beside a bed is still a bedroom; with a dining table too it is an open home
    const use = has("bedroom") && !has("dining") ? USES.find((u) => u.kind === "bedroom") : USES.find((u) => items.some((i) => u.items.test(i)));
    if (!use) return r;
    let name = use.name;
    for (let n = 2; taken.has(name); n++) name = `${use.name} ${n}`;
    taken.add(name);
    changed = true;
    return { ...r, name, kind: use.kind };
  });
  return changed ? { ...p, rooms } : p;
};
