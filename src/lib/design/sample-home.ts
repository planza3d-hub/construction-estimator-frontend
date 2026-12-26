// The walk through a home nobody has designed yet: every room gets a ready-made
// look, so the visitor sees a finished home and not bare plaster. Only shown –
// the plan and the BOQ never see it.
import type { DesignFinish, FloorPlan, Room, RoomDesign } from "@/lib/types";
import { pointInPolygon, polygonArea } from "@/lib/geometry";
import { diningBeside, sampleFurniture } from "./auto-furnish";
import { LOOKS, applyDesign, designOf, groupOf } from "./room-design";

/** One stone through the whole home, as it is usually laid. */
const FLOOR: DesignFinish = { material: "marble_beige", color: "#e6dfd3" };
const WET: DesignFinish = { material: "granite", color: "#b9b4ac" };
const BATH: DesignFinish = { material: "travertine", color: "#e3dacb" };
const BEDROOMS = ["white-walnut", "lit-curve", "palm-beige"];
const OPEN = new Set(["balcony", "terrace", "verandah", "parking", "garage", "duct", "lift", "staircase", "stairs", "open", "garden", "courtyard"]);

const lookOf = (id: string) => LOOKS.find((l) => l.id === id)!.design;

function sampleLook(room: Room, nth: number): RoomDesign | null {
  if (OPEN.has(room.kind)) return null;
  const group = groupOf(room.kind);
  if (!group) return null;
  const area = polygonArea(room.polygon);
  if (group === "living") {
    const d = lookOf(area > 24 ? "walnut-marble" : "warm-modern");
    // a small room breathes with fewer pieces
    const skip = new Set(area < 20 ? ["armchair", "floor-lamp"] : []);
    return { ...d, room_id: room.id, wall: { material: "paint", color: "#ede8df" }, floor: FLOOR, light: { ...d.light, tone: "neutral" }, furniture: d.furniture.filter((f) => !skip.has(f.item)) };
  }
  if (group === "bedroom") {
    const d = lookOf(BEDROOMS[nth % BEDROOMS.length]);
    const skip = new Set(area < 14 ? ["pouf", "bookshelf", "potted-plant", "floor-lamp"] : []);
    return {
      ...d,
      room_id: room.id,
      floor: FLOOR,
      light: { ...d.light, tone: "neutral" },
      wall: { material: "paint", color: "#ece8e0" },
      accent: d.accent === "#c58f8c" ? "#9c8f80" : d.accent,
      furniture: d.furniture.filter((f) => !skip.has(f.item)).map((f) => (f.item === "bed-king" && area < 15 ? { ...f, item: "bed-queen", style: "panelled" } : f)).map((f) => (f.second === "#e3d6ca" ? { ...f, second: "#e4ddd1" } : f)),
    };
  }
  if (group === "kitchen") {
    const d = lookOf("italian-walnut");
    return { ...d, room_id: room.id, floor: FLOOR, kitchen: { ...d.kitchen!, island: area > 16, tall: area > 9, upper: area > 9 ? d.kitchen!.upper : "cabinets" }, light: { ...d.light, tone: "neutral", fixture: "none" } };
  }
  const bath = room.kind === "toilet" || room.kind === "bathroom";
  const wet = bath || room.kind === "utility" || room.kind === "wash";
  const d = lookOf("plain-white");
  return { ...d, room_id: room.id, wall: bath ? BATH : d.wall, floor: wet ? WET : FLOOR, light: { ...d.light, tone: room.kind === "pooja" ? "warm" : d.light.tone } };
}

/** The plan as a finished home. Rooms with a design or furniture of their own stay as they are. */
export function sampleHome(plan: FloorPlan, clear: number): FloorPlan {
  const own = new Set(plan.rooms.filter((r) => r.polygon.length < 3 || designOf(plan, r.id) || (plan.objects ?? []).some((o) => pointInPolygon(o, r.polygon))).map((r) => r.id));
  let out = plan;
  let bed = 0;
  for (const room of plan.rooms) {
    if (own.has(room.id)) continue;
    const d = sampleLook(room, room.kind === "bedroom" ? bed++ : 0);
    if (!d) continue;
    out = applyDesign(out, d, clear).plan;
    if (/dining/i.test(room.name) && groupOf(room.kind) === "living") out = { ...out, objects: [...(out.objects ?? []), ...diningBeside(out, room)] };
  }
  // bathrooms, dining, pooja and the like: their usual pieces
  return { ...out, objects: [...(out.objects ?? []), ...sampleFurniture(out)] };
}
