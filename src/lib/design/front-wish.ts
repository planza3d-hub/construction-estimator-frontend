// Changes a front from simple sentences without Claude: "darker stone",
// "add louvres on the left", "glass railing", "remove the frame". It does what
// it is sure about and names what it did not understand.
import type { DesignFinish, FrontDesign, FrontElement } from "@/lib/types";
import { FRONT_LOOKS, type FrontLook } from "./front-looks";
import { type FrontSheet, openingsSeen } from "./front-sheet";
import { FRONT_CHOICES, FRONT_KINDS, FRONT_MATERIALS } from "./front-words";
import { COLOURS, has, mix, pick } from "./wish-reader";

const MATERIALS: Record<string, [string, string | null]> = {
  "texture paint": ["texture_paint", null], texture: ["texture_paint", null], "exposed brick": ["brick", "#a65a40"], brick: ["brick", "#a65a40"], bricks: ["brick", "#a65a40"], concrete: ["concrete", "#c4c0b9"], "black granite": ["granite", "#2f3032"], granite: ["granite", "#5b5a58"],
  sandstone: ["travertine", "#d8b482"], travertine: ["travertine", "#d6c4a8"], "white marble": ["marble_white", "#ece9e4"], marble: ["marble_white", "#ece9e4"], stone: ["stone", "#a3937c"], stones: ["stone", "#a3937c"], laterite: ["brick", "#9c5f45"],
  walnut: ["walnut", "#7b5438"], oak: ["oak", "#b98d5f"], teak: ["teak", "#96622f"], wooden: ["teak", "#a0683c"], wood: ["teak", "#a0683c"], hpl: ["teak", "#a0683c"], wpc: ["teak", "#a0683c"], metal: ["metal", "#2f3134"], steel: ["metal", "#2f3134"], aluminium: ["metal", "#3a3c3e"], acp: ["metal", "#8d9094"], plants: ["leaf", "#5f7f45"], paint: ["paint", null],
};
/** What people call the parts. */
const PARTS: [RegExp, string][] = [
  [/\b(ground floor|lower floor|ground storey|downstairs)\b/, "ground"],
  [/\b(compound( wall)?|boundary( wall)?)\b/, "compound"],
  [/\b(main )?gates?\b/, "gate"],
  [/\b(main |front |entrance )?doors?\b/, "door"],
  [/\brailings?\b/, "railing"],
  [/\bparapets?\b/, "parapet"],
  [/\b(plinth|base of the house)\b/, "plinth"],
  [/\b(window frames?|windows?|grilles?|grills?|sun ?shades?|chajjas?)\b/, "windows"],
];
const KINDS: [RegExp, string][] = [
  [/\b(name ?plate|name board|house name|the name)\b/, "plate"],
  [/\b(horizontal louvres?|horizontal louvers?|horizontal slats?)\b/, "louvres"],
  [/\b(louvres?|louvers?|fins?|slats?|battens?|vertical (lines|strips))\b/, "fins"],
  [/\b(jaalis?|jalis?|screens?|breeze blocks?|cnc)\b/, "screen"],
  [/\b(box frames?|frames?|portals?|white box)\b/, "frame"],
  [/\b(led )?strips?( lights?)?\b|\b(cove|warm|profile|led|hidden) lights?\b|\blights? under\b/, "strip"],
  [/\b(wall lights?|lights|lamps?|lanterns?)\b|\blight$/, "lamp"],
  [/\b(canopy|canopies|porch)\b/, "canopy"],
  [/\bpergolas?\b/, "pergola"],
  [/\b(sloped roof|sloping roof|tiled roof|roof tiles?|roof)\b/, "roof"],
  [/\b(pillars?|columns?)\b/, "column"],
  [/\barch(es)?\b/, "arch"],
  [/\bcornices?\b/, "cornice"],
  [/\b(bands?|borders?)\b/, "band"],
  [/\bgrooves?\b/, "grooves"],
  [/\b(green wall|vertical garden)\b/, "green"],
  [/\b(planters?|plants?|flower box(es)?)\b/, "planter"],
  [/\b(domes?|chhatris?|chatris?)\b/, "dome"],
  [/\bpediments?\b/, "pediment"],
  [/\bblocks?\b/, "block"],
  [/\b(cladding|panelling|paneling|tower|panels?)\b/, "cladding"],
];

export interface FrontAnswer {
  design: FrontDesign;
  changes: string[];
  missed: string[];
}

/** The look that the first words ask for. */
export function firstFrontLook(text: string): FrontLook {
  const s = text.toLowerCase();
  const id = /kerala|mangalore|tiled|slop(ed|ing) roof|traditional/.test(s) ? "tiled_roof"
    : /rajasthan|heritage|jharokha|jaali|jali|sandstone|temple|palace/.test(s) ? "heritage"
    : /classic|colonial|column|pillar|european|roman|villa/.test(s) ? "classic"
    : /brick|concrete|industrial/.test(s) ? "brick_concrete"
    : /simple|budget|low cost|cheap/.test(s) ? "simple"
    : /minimal|pure white|all white/.test(s) ? "white_minimal"
    : /wood|louvre|louver|warm/.test(s) ? "wood_stone"
    : "modern_box";
  return FRONT_LOOKS.find((l) => l.id === id)!;
}

/** The part a word means, from this house's own look for it. */
function sample(kind: string, sheet: FrontSheet): FrontElement | null {
  const k = kind === "green" ? "cladding" : kind;
  for (const l of FRONT_LOOKS) {
    const e = l.make(sheet).elements.find((x) => x.kind === k && (kind !== "green" || x.name === "Colour panel"));
    if (e) return kind === "green" ? { ...e, name: "Green wall", material: "leaf", color: "#5f7f45", out: 0.1 } : e;
  }
  const W = sheet.width;
  const [g, r] = [sheet.levels[1], sheet.levels[sheet.levels.length - 1]];
  const base = { out: 0.12, size: 0, pitch: 0, count: 1, material: "paint", color: "#f1eee7" };
  if (kind === "louvres") return { ...base, name: "Level louvres", kind, style: "straight", x0: W * 0.05, x1: W * 0.35, z0: r - 2.4, z1: r - 0.2, material: "teak", color: "#a0683c", pitch: 0.16, size: 0.05 };
  if (kind === "pergola") return { ...base, name: "Pergola", kind, style: "beams", x0: W * 0.55, x1: W - 0.2, z0: r + 2.2, z1: r + 2.5, out: 0.5, material: "teak", color: "#8f5b33" };
  if (kind === "plate") return { ...base, name: "Name plate", kind, style: "plain", x0: W / 2 - 0.4, x1: W / 2 + 0.4, z0: g + 1.4, z1: g + 1.7, material: "metal", color: "#3a3330" };
  if (kind === "block") return { ...base, name: "Block", kind, style: "box", x0: 0, x1: W * 0.3, z0: r, z1: r + 1.5 };
  return null;
}

/** Colour and material named in a sentence. */
function finish(s: string, now: DesignFinish): DesignFinish | null {
  const m = pick(s, MATERIALS);
  const c = pick(m ? s.replace(m[0], " ") : s, COLOURS);
  const out = { ...now };
  let hit = false;
  if (m) {
    out.material = m[1][0];
    out.color = m[1][1] ?? out.color;
    hit = true;
  }
  if (c) {
    // a colour alone on wood or stone stays that material when it is a natural shade of it
    out.color = c[1];
    hit = true;
  }
  if ((has(s, "dark") && !c) || has(s, "darker")) [out.color, hit] = [mix(out.color, 0, 0.35), true];
  if ((has(s, "light") && !m && !c) || has(s, "lighter") || has(s, "brighter")) [out.color, hit] = [mix(out.color, 255, 0.35), true];
  return hit ? out : null;
}

const NAMES: Record<string, string> = { ground: "Ground floor", compound: "Compound wall", gate: "Gate", door: "Main door", railing: "Railings", parapet: "Parapet", plinth: "Base", windows: "Windows", wall: "Walls" };

export function readFrontWish(text: string, design: FrontDesign, sheet: FrontSheet): FrontAnswer {
  let d = design;
  const changes: string[] = [];
  const missed: string[] = [];
  const clauses = text.toLowerCase().replace(/\s+/g, " ").split(/[,.;\n]|\band also\b|\bthen\b|\band (?=(?:add|remove|make|change|use|put|give|paint|the|darker|lighter|glass|no|wooden|white|black)\b)/).map((c) => c.trim()).filter((c) => c.length > 2)
    // "glass railing and brown gate" are two wishes, "beige and white walls" is one
    .flatMap((c) => {
      const both = c.split(" and ");
      const names = (q: string) => /\bwalls?\b/.test(q) || PARTS.some(([r]) => r.test(q)) || KINDS.some(([r]) => r.test(q));
      return both.length > 1 && both.every(names) ? both : [c];
    });
  for (const s of clauses) {
    const gone = /\b(remove|delete|without|no|take away|hide|dont want|don't want)\b/.test(s);
    const add = /\b(add|put|place|include|want|need|give|with|more)\b/.test(s);
    const left = /\bleft\b/.test(s);
    const right = /\bright\b/.test(s);
    const kind = KINDS.find(([r]) => r.test(s))?.[1];
    const named0 = PARTS.find(([r]) => r.test(s))?.[1];
    // "a canopy over the door": the canopy is meant, the door only says where
    const where = !!kind && kind !== "arch" && kind !== "frame" && /\b(over|above|below|under|near|beside|around|at|by|next to|on|along)\b/.test(s);
    const part = where && (named0 === "door" || named0 === "windows" || named0 === "ground" || named0 === "gate") ? undefined : named0;
    // an element that is there, by its own name first
    const words = (e: FrontElement) => e.name.toLowerCase().split(" ").filter((w) => w.length > 3 && !["left", "right", "main", "wall", "walls", "light", "lights", "upper", "lower", "front"].includes(w));
    const mine = d.elements.filter((e) => (kind && kind !== "green" ? e.kind === kind || (kind === "cladding" && e.kind === "cladding" && words(e).some((w) => s.includes(w))) : !part && words(e).some((w) => s.includes(w))));
    const named = mine.filter((e) => words(e).some((w) => s.includes(w)));
    const there = (named.length ? named : mine).filter((e) => (left ? e.x0 + e.x1 < sheet.width : right ? e.x0 + e.x1 > sheet.width : true));
    const set = (e: FrontElement, patch: Partial<FrontElement>) => (d = { ...d, elements: d.elements.map((x) => (x.name === e.name ? { ...x, ...patch } : x)) });

    if (kind === "plate" && !gone) {
      // the name as it was typed, with its capitals
      const at = text.toLowerCase().replace(/\s+/g, " ").indexOf(s);
      const name = text.replace(/\s+/g, " ").slice(at, at + s.length).replace(/^.*?\b(name ?plate|name board|house name|the name)\b/i, "").replace(/\b(near|beside|next to|at|on|above|by) (the )?(main |front )?(door|gate|entrance|wall).*$/i, "").replace(/^[\s:"“'-]*(saying|with|as|is|of|to|that says)?[\s:"“'-]*/i, "").replace(/["”']+\s*$/, "").trim();
      const old = d.elements.find((e) => e.kind === "plate");
      const e = old ?? sample("plate", sheet);
      if (e && (name || !old)) {
        const next = { ...e, ...(name ? { text: name } : {}) };
        d = { ...d, elements: old ? d.elements.map((x) => (x === old ? next : x)) : [...d.elements, next] };
        changes.push(name ? `Name plate: ${name}.` : "Added: name plate. Write the name you want, such as “name plate Sri Nilaya”.");
      } else missed.push(s);
      continue;
    }
    if (gone && (kind || (!part && there.length))) {
      if (there.length) {
        d = { ...d, elements: d.elements.filter((e) => !there.includes(e)) };
        changes.push(`Removed: ${there.map((e) => e.name.toLowerCase()).join(", ")}.`);
      } else missed.push(`There are no ${FRONT_KINDS[(kind === "green" ? "cladding" : kind) as keyof typeof FRONT_KINDS].toLowerCase()} to remove`);
      continue;
    }
    if (part) {
      const key = part as "ground" | "compound" | "gate" | "door" | "railing" | "parapet" | "plinth" | "windows";
      const label = NAMES[key];
      const before = changes.length;
      const style = <T extends keyof typeof FRONT_CHOICES>(list: T, map: Record<string, string>) => Object.entries(map).find(([w]) => new RegExp(`\\b${w}`).test(s))?.[1] as keyof (typeof FRONT_CHOICES)[T] | undefined;
      if (key === "railing" || key === "parapet") {
        const st = gone && key === "parapet" ? "none" : style("parapet", { glass: "glass", solid: "solid", "closed|brick wall": "solid", "jaa?li": "jaali", "level|horizontal|line": "lines", "bar|vertical|metal|steel|iron|grill": "bars" } as Record<string, string>);
        const c = pick(s, COLOURS);
        if (st || c) d = { ...d, [key]: { style: st ?? d[key].style, color: c?.[1] ?? d[key].color } };
        if (st || c) changes.push(`${label}: ${[c?.[0], st && FRONT_CHOICES.parapet[st as "glass"].toLowerCase()].filter(Boolean).join(", ")}.`);
      } else if (key === "windows") {
        const w = { ...d.windows };
        const size = /\b(bigger|larger|wider|taller|big|large)\b/.test(s) ? 1 : /\b(smaller|narrower)\b/.test(s) ? -1 : 0;
        if (size) {
          const plans = [...new Set(sheet.storeys.map((q) => q.plan))];
          const seen = openingsSeen({ ...sheet, faces: sheet.open }, ["window"]).filter((o) => (left ? o.x0 + o.x1 < sheet.width : right ? o.x0 + o.x1 > sheet.width : true));
          const next = seen.map((o) => {
            const st = sheet.storeys[o.storey];
            const id = `${plans.indexOf(st.plan)}/${o.id}`;
            const was = d.openings?.find((q) => q.id === id) ?? { width: o.x1 - o.x0, height: o.z1 - o.z0, sill: o.z0 - st.z };
            const sill = Math.max(0.1, was.sill - 0.25 * size);
            return { ...was, id, width: was.width * (size > 0 ? 1.25 : 0.8), height: was.height + was.sill - sill, sill };
          });
          d = { ...d, openings: [...(d.openings ?? []).filter((q) => !next.some((x) => x.id === q.id)), ...next] };
          changes.push(`Windows ${size > 0 ? "larger" : "smaller"}, as far as the walls allow.`);
        } else if (/shade|chajja/.test(s)) w.shade = gone ? "none" : /tile/.test(s) ? "tiled" : "slab";
        else if (/grill/.test(s)) w.bars = gone ? "none" : /vertical|upright/.test(s) ? "vertical" : /horizontal|level/.test(s) ? "horizontal" : "grid";
        else if (/\barch/.test(s)) w.surround = "arch";
        else if (/\bbox/.test(s)) w.surround = "box";
        else if (/\b(trim|border)/.test(s)) w.surround = gone ? "none" : "flat";
        else {
          const c = pick(s, COLOURS) ?? pick(s, { wooden: "#7a4e2e", wood: "#7a4e2e" });
          if (c) w.frame = c[1];
        }
        if (JSON.stringify(w) !== JSON.stringify(d.windows)) {
          d = { ...d, windows: w };
          changes.push("Windows changed as you asked.");
        }
      } else if (key === "ground") {
        if (gone) d = { ...d, ground: null };
        else {
          const f = finish(s, d.ground ?? d.wall);
          if (f) d = { ...d, ground: f };
        }
        if (d.ground !== design.ground) changes.push(gone ? "The ground floor is like the other walls." : `Ground floor: ${FRONT_MATERIALS[d.ground!.material as "stone"].toLowerCase()}.`);
      } else {
        const now = d[key] as DesignFinish & { style?: string };
        const f = finish(s, now);
        const st = key === "gate" ? style("gate", { "slat|horizontal": "slats", "bar|vertical": "bars", "solid|closed|panel": "solid", "jaa?li": "jaali" } as Record<string, string>) : key === "door" ? style("door", { panel: "panel", glass: "glass", "groove|line|slat": "slats", "plain|flush": "flush" }) : undefined;
        if (f || st) {
          d = { ...d, [key]: { ...now, ...(f ?? {}), ...(st ? { style: st } : {}) } };
          changes.push(`${label}: ${[f && FRONT_MATERIALS[f.material as "stone"].toLowerCase(), st].filter(Boolean).join(", ")}.`);
        }
      }
      if (changes.length === before) missed.push(s);
      continue;
    }
    if (there.length && !(add && (left || right) && !mine.length)) {
      let did = false;
      for (const e of there) {
        const f = finish(s, e);
        const patch: Partial<FrontElement> = f ? { material: f.material, color: f.color } : {};
        if (/\b(bigger|wider|larger)\b/.test(s)) Object.assign(patch, { x0: e.x0 - (e.x1 - e.x0) * 0.15, x1: e.x1 + (e.x1 - e.x0) * 0.15 });
        if (/\b(taller|higher)\b/.test(s)) patch.z1 = e.z1 + 0.6;
        if (/\b(smaller|narrower)\b/.test(s)) Object.assign(patch, { x0: e.x0 + (e.x1 - e.x0) * 0.13, x1: e.x1 - (e.x1 - e.x0) * 0.13 });
        if (/\b(shorter|lower)\b/.test(s)) patch.z1 = Math.max(e.z0 + 0.3, e.z1 - 0.6);
        if (/\b(thicker|bolder|deeper)\b/.test(s)) Object.assign(patch, { size: (e.size || 0.2) * 1.4, out: e.out * 1.3 });
        if (/\b(thinner|slimmer)\b/.test(s)) patch.size = (e.size || 0.2) * 0.65;
        if (/\bto the (left|right)\b|\bmove\b/.test(s) && /\b(left|right)\b/.test(s)) {
          const w = e.x1 - e.x0;
          Object.assign(patch, left ? { x0: 0.15, x1: 0.15 + w } : { x0: sheet.width - 0.15 - w, x1: sheet.width - 0.15 });
        }
        if (/\bmore\b/.test(s) && (e.kind === "lamp" || e.kind === "column")) patch.count = e.count + 2;
        if (Object.keys(patch).length) {
          set(e, patch);
          did = true;
        }
      }
      if (did) {
        changes.push(`${there.map((e) => e.name).join(", ")}: changed.`);
        continue;
      }
      if (kind) {
        missed.push(`The front already has ${there[0].name.toLowerCase()}`);
        continue;
      }
    }
    if (kind && (add || !there.length || /^\w+( \w+)?$/.test(s) || finish(s, d.wall))) {
      const e = sample(kind, sheet);
      if (e) {
        const f = finish(s, e);
        const w = e.x1 - e.x0;
        const side = left ? { x0: 0.15, x1: 0.15 + Math.min(w, sheet.width * 0.4) } : right ? { x0: sheet.width - 0.15 - Math.min(w, sheet.width * 0.4), x1: sheet.width - 0.15 } : {};
        let name = e.name;
        for (let k = 2; d.elements.some((x) => x.name === name); k++) name = `${e.name} ${k}`;
        d = { ...d, elements: [...d.elements, { ...e, ...(f ?? {}), ...side, name }] };
        if (kind === "roof" && e.style === "hip") d = { ...d, parapet: { ...d.parapet, style: "none" } };
        changes.push(`Added: ${name.toLowerCase()}.`);
        continue;
      }
    }
    // no part named: the walls
    const f = /\b(walls?|house|paint|colour|color|front|exterior|upper floor)\b/.test(s) || clauses.length === 1 ? finish(s, d.wall) : null;
    if (f) {
      d = { ...d, wall: f };
      changes.push(`Walls: ${pick(s, COLOURS)?.[0] ?? FRONT_MATERIALS[f.material as "stone"].toLowerCase()}.`);
    } else missed.push(s);
  }
  return { design: changes.length ? { ...d, summary: sayFront(d) } : d, changes, missed };
}

/** One sentence about a front that was changed without Claude. */
export function sayFront(d: FrontDesign): string {
  const of = (f: DesignFinish) => (f.material === "paint" ? "painted walls" : (FRONT_MATERIALS[f.material as "stone"] ?? f.material).toLowerCase());
  const parts = [...new Set(d.elements.map((e) => e.name.toLowerCase()))].slice(0, 5);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  const walls = d.ground ? `${of(d.wall)} above, ${of(d.ground)} on the ground floor` : of(d.wall);
  return `${walls[0].toUpperCase()}${walls.slice(1)}${list ? `, with ${list}` : ""}.`;
}
