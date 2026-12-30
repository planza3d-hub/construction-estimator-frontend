// What a design is made of: its colours for the eye, and the build sheet with
// every finish, piece and measure for the site.
import type { FloorPlan, FrontDesign } from "@/lib/types";
import { catalogItem } from "@/lib/design/catalog";
import { COUNTER_MATERIALS, FLOOR_MATERIALS, FURNITURE_MATERIALS, SHUTTER_MATERIALS, SPLASH_MATERIALS, WALL_MATERIALS } from "@/lib/design/room-design";
import { FRONT_KINDS, FRONT_MATERIALS } from "@/lib/design/front-words";
import { showOf } from "./showroom";
import type { TrendDesign } from "./types";

const NAMES: Record<string, string> = { ...FRONT_MATERIALS, ...FURNITURE_MATERIALS, ...COUNTER_MATERIALS, ...SPLASH_MATERIALS, ...FLOOR_MATERIALS, ...SHUTTER_MATERIALS, ...WALL_MATERIALS, metal: "Metal", glass: "Glass", mirror: "Mirror", light: "Light" };
export const materialName = (id: string) => NAMES[id] ?? id;

export interface Tone {
  role: string;
  material: string;
  color: string;
}

/** Colours and materials, the largest surfaces first; each colour once. */
export function tonesOf(t: TrendDesign): Tone[] {
  const out: Tone[] = [];
  const add = (role: string, f: { material: string; color: string } | null | undefined) => {
    if (f && !out.some((x) => x.color.toLowerCase() === f.color.toLowerCase() && x.material === f.material)) out.push({ role, material: f.material, color: f.color });
  };
  if (t.kind === "front") {
    const f = showOf(t).plans[0]?.front;
    if (!f) return out;
    add("Walls", f.wall);
    add("Ground floor", f.ground);
    for (const e of f.elements) if (e.material !== "light" && e.kind !== "lamp") add(e.name, e);
    add("Front door", f.door);
    add("Compound wall", f.compound);
    add("Window frames", { material: "metal", color: f.windows.frame });
    return out.slice(0, 7);
  }
  const r = t.recipe;
  if (t.part === "floor") {
    add("Floor", r.floor);
    return out;
  }
  if (t.part === "ceiling") {
    add("Ceiling", { material: "paint", color: r.ceiling.color });
    add("Wood", r.ceiling.finish);
    return out;
  }
  if (t.part === "wall") {
    add("Walls", r.wall);
    if (r.feature.place !== "none") add("Special wall", r.feature);
    add("Ceiling", { material: "paint", color: r.ceiling.color });
    if (r.curtain.style !== "none") add("Curtains", { material: "linen", color: r.curtain.color });
    add("Accent", { material: "velvet", color: r.accent });
    return out;
  }
  const k = r.kitchen;
  if (k) {
    add("Base units", k.lower_finish);
    if (k.upper !== "none" && k.upper !== "shelves") add("Wall units", k.upper_finish);
    if (k.tall) add("Tall units", k.tall_finish);
    add("Worktop", k.counter);
    add("Splashback", k.splash);
    add("Handles and tap", { material: "metal", color: k.metal });
  }
  add("Walls", r.wall);
  if (r.feature.place !== "none") {
    add(r.feature.place === "tv" ? "TV wall" : r.feature.place === "bed" ? "Bed wall" : "Sofa wall", r.feature);
    add("Centre slab", r.feature.centre);
  }
  add("Floor", r.floor);
  for (const f of r.furniture) {
    const name = catalogItem(f.item)?.name.replace(/ –.*/, "") ?? f.item;
    if (["ceiling-fan", "wall-art", "potted-plant", "floor-lamp", "wall-light"].includes(f.item)) continue;
    add(name, f);
    if (f.second) add(`${name}, second colour`, { material: f.item === "wardrobe" ? (f.style === "gloss" ? "gloss" : "matte") : "paint", color: f.second });
  }
  const seen = new Map<string, Tone>();
  for (const p of t.pieces ?? []) for (const x of p.parts) if (!["light", "mirror", "glass"].includes(x.material)) seen.set(`${x.material}${x.color}`, { role: p.name, material: x.material, color: x.color });
  // the materials of our own pieces that say most: stone, wood, metal
  for (const want of [/marble|travertine|granite/, /walnut|oak|teak|linen/, /metal/]) add([...seen.values()].find((x) => want.test(x.material))?.role ?? "", [...seen.values()].find((x) => want.test(x.material)));
  return out.slice(0, 9);
}

/** Five colours that stand for the design. */
export function paletteOf(t: TrendDesign): string[] {
  const out: string[] = [];
  const far = (a: string, b: string) => [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
  const accent = t.kind === "front" || t.part ? [] : [t.recipe.accent];
  for (const c of [...tonesOf(t).map((x) => x.color), ...accent]) if (out.every((o) => far(o, c) > 45)) out.push(c);
  return out.slice(0, 5);
}

export interface Line {
  name: string;
  finish: string;
  color: string;
  second?: string | null;
  size: string;
  /** Middle of the piece from the left and the lower wall of the room, or its place on the front. */
  at: string;
}
export interface Sheet {
  title: string;
  /** Size of the room or front. */
  size: string;
  surfaces: Line[];
  pieces: Line[];
}

const m = (v: number) => `${v.toFixed(2)}`;
const mm = (v: number) => `${Math.round(v * 1000)}`;

function frontSheet(name: string, plan: FloorPlan, f: FrontDesign): Sheet {
  const xs = f.made_for.x;
  const zs = f.made_for.z;
  const flat = (label: string, x: { material: string; color: string } | null | undefined): Line[] => (x ? [{ name: label, finish: materialName(x.material), color: x.color, size: "", at: "" }] : []);
  return {
    title: name,
    size: `${m((xs[xs.length - 1] ?? 0) - (xs[0] ?? 0))} m wide, floors at ${zs.map((z) => m(z)).join(", ")} m`,
    surfaces: [
      ...flat("Walls", f.wall),
      ...flat("Ground floor", f.ground),
      ...flat("Plinth", f.plinth),
      ...flat("Front door", f.door),
      ...flat("Gate", f.gate),
      ...flat("Compound wall", f.compound),
      { name: "Trim", finish: "Paint", color: f.trim, size: "", at: "" },
      { name: "Window frames", finish: "Metal", color: f.windows.frame, size: "", at: "" },
      { name: "Railing", finish: f.railing.style, color: f.railing.color, size: "", at: "" },
    ],
    pieces: f.elements.map((e) => ({ name: e.name, finish: `${FRONT_KINDS[e.kind as keyof typeof FRONT_KINDS] ?? e.kind}, ${materialName(e.material)}`, color: e.color, second: e.second, size: `${mm(e.x1 - e.x0)} × ${mm(e.z1 - e.z0)}, stands out ${mm(e.out)}`, at: `x ${m(e.x0)} – ${m(e.x1)}, height ${m(e.z0)} – ${m(e.z1)}` })),
  };
}

/** Every finish and piece with its size and place, exactly as built in 3D. */
export function sheetOf(t: TrendDesign): Sheet {
  const { plans, intake } = showOf(t);
  const plan = plans[0];
  if (t.kind === "front") return plan.front ? frontSheet(t.name, plan, plan.front) : { title: t.name, size: "", surfaces: [], pieces: [] };
  const r = t.recipe;
  const room = plan.rooms[0].polygon;
  const [w, d] = [Math.max(...room.map((p) => p.x)), Math.max(...room.map((p) => p.y))];
  const surface = (name: string, f: { material: string; color: string } | null | undefined, more = ""): Line[] => (f ? [{ name, finish: [materialName(f.material), more].filter(Boolean).join(", "), color: f.color, size: "", at: "" }] : []);
  const k = r.kitchen;
  return {
    title: t.name,
    size: `${m(w)} × ${m(d)} m, ${m((intake.building?.ground_floor_height ?? 3) - 0.125)} m high`,
    surfaces: [
      ...surface("Walls", r.wall),
      ...(r.feature.place !== "none" ? surface("Special wall", r.feature, r.feature.style) : []),
      ...surface("Centre slab", r.feature.place !== "none" ? r.feature.centre : null),
      ...surface("Floor", r.floor),
      ...surface("Ceiling", { material: "paint", color: r.ceiling.color }, `${r.ceiling.style}${r.ceiling.glow ? " with hidden light" : ""}`),
      ...(r.curtain.style !== "none" ? [{ name: "Curtains", finish: r.curtain.style, color: r.curtain.color, size: "", at: "" }] : []),
      ...(k
        ? [
            ...surface("Base units", k.lower_finish, `${k.front} shutters`),
            ...surface("Wall units", k.upper_finish, k.upper),
            ...surface("Tall units", k.tall ? k.tall_finish : null),
            ...surface("Worktop", k.counter),
            ...surface("Splashback", k.splash),
            ...surface("Handles, tap, lamps", { material: "metal", color: k.metal }),
          ]
        : []),
    ],
    pieces: (plan.objects ?? []).map((o) => ({
      name: o.label || catalogItem(o.item)?.name || o.item,
      finish: o.parts?.length ? [...new Set(o.parts.map((p) => materialName(p.material)))].join(", ") : o.material ? materialName(o.material) : "",
      color: o.parts?.length ? o.parts[0].color : (o.color ?? catalogItem(o.item)?.color ?? "#cccccc"),
      second: o.second,
      size: `${mm(o.width)} × ${mm(o.depth)} × ${mm(o.height ?? catalogItem(o.item)?.h ?? 0)}`,
      at: `x ${m(o.x)}, y ${m(o.y)}${(o.elevation ?? 0) > 0.01 ? `, ${m(o.elevation!)} m up` : ""}${Math.round(o.rotation) % 360 ? `, turned ${Math.round(((o.rotation % 360) + 360) % 360)}°` : ""}`,
    })),
  };
}
