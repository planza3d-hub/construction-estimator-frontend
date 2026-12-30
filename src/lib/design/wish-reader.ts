// Understands simple wishes ("sage green base cabinets, open shelves, black
// granite worktop") without Claude, so changes are free and instant. It only
// does what it is sure about and says which part it did not understand.
import type { DesignFinish, KitchenDesign, RoomDesign, StorageDesign } from "@/lib/types";
import { COUNTER_MATERIALS, DESIGN_ITEMS, CEILING_STYLES, FLOOR_MATERIALS, FURNITURE_MATERIALS, LOOKS, SHUTTER_MATERIALS, SPLASH_MATERIALS, STORAGE_MATERIALS, WALL_MATERIALS, type RoomGroup } from "./room-design";

export interface WishAnswer {
  design: Omit<RoomDesign, "room_id">;
  /** What was changed, in words for the customer. */
  changes: string[];
  /** Something asked for was there already. */
  already: boolean;
  /** Parts of the wish that were not understood. */
  missed: string[];
}

/** Paint and laminate shades as they are sold here. Longer names first when matching. */
export const COLOURS: Record<string, string> = {
  "off white": "#f1ede4", ivory: "#efe8d8", cream: "#ece2cf", white: "#f4f3f0", beige: "#d9cab3", sand: "#d3c0a2", taupe: "#a89a8a", greige: "#c2b8aa", cashmere: "#cdbfae", champagne: "#dccbb0",
  "light grey": "#cfcfcc", "dark grey": "#55585b", charcoal: "#3a3c3e", anthracite: "#35383b", graphite: "#45484b", slate: "#5d666e", grey: "#9a9b9a", gray: "#9a9b9a", black: "#232425",
  "sage green": "#94a187", sage: "#94a187", "olive green": "#74764f", olive: "#74764f", "forest green": "#2f4a3b", "bottle green": "#1f4436", "emerald green": "#1f6650", emerald: "#1f6650", "mint green": "#b9d2c0", mint: "#b9d2c0", "pista green": "#b5c49a", pista: "#b5c49a", "dark green": "#2f4a3b", "light green": "#b5c8ac", green: "#6f8a68",
  "navy blue": "#26364f", navy: "#26364f", "sky blue": "#a9c6d8", "powder blue": "#b4c5d2", "dusty blue": "#8299ab", "dark blue": "#26364f", "light blue": "#a9c6d8", teal: "#2f6b6d", turquoise: "#5fa8a3", blue: "#4c6d92",
  terracotta: "#b7674a", rust: "#a2532f", maroon: "#6b2a2f", burgundy: "#5f2832", wine: "#5f2832", "brick red": "#9c4a3a", red: "#a8372f", coral: "#d98672", peach: "#e8bfa4", "blush pink": "#dcb8ad", "dusty pink": "#cfa49b", "rose pink": "#d3a09c", pink: "#dba9a6", lavender: "#b8adc9", mauve: "#a88a9c", purple: "#6c4f7c",
  mustard: "#c99a3a", yellow: "#dfb94e", orange: "#cd7a3c", caramel: "#b27b4c", tan: "#b98f66", chocolate: "#4d3327", coffee: "#5b4132", brown: "#7a573e", 
};
const METALS: Record<string, string> = { "rose gold": "#b9806a", gold: "#a98545", brass: "#a07c3f", copper: "#a8623f", bronze: "#6b5138", chrome: "#c6c8ca", steel: "#a7aaac", silver: "#b9bbbd", nickel: "#a9a59c", black: "#2a2b2c" };
const WOODS: Record<string, [string, string]> = { walnut: ["walnut", "#7b5438"], "light oak": ["oak", "#c9a579"], oak: ["oak", "#b98d5f"], teak: ["teak", "#96622f"], "dark wood": ["walnut", "#5a3b28"], "light wood": ["oak", "#c9a579"], wooden: ["oak", "#b58a5c"], wood: ["oak", "#b58a5c"] };
const STONES: Record<string, [string, string]> = {
  "black marble": ["marble_black", "#26262a"], "white marble": ["marble_white", "#ece9e4"], "beige marble": ["marble_beige", "#dccfbb"], "italian marble": ["marble_white", "#e9e4db"], statuario: ["marble_white", "#efedea"], carrara: ["marble_white", "#e6e6e5"], marble: ["marble_white", "#ece9e4"],
  "black granite": ["granite", "#2b2b2d"], "grey granite": ["granite", "#8b8a87"], granite: ["granite", "#4a4a4b"], travertine: ["travertine", "#d6c4a8"], "white quartz": ["quartz", "#efeeeb"], "black quartz": ["quartz", "#2b2b2d"], "grey quartz": ["quartz", "#a9a8a5"], quartz: ["quartz", "#eceae6"],
};
const OTHER: Record<string, [string, string | null]> = {
  "subway tiles": ["tile", "#f1efea"], "metro tiles": ["tile", "#f1efea"], "brick tiles": ["tile", "#f1efea"], tiles: ["tile", null], tile: ["tile", null], brick: ["brick", "#a9614a"], stone: ["stone", "#b1a48f"], wallpaper: ["wallpaper", null], "texture paint": ["texture_paint", null], fabric: ["linen", null],
  velvet: ["velvet", null], leather: ["leather", null], linen: ["linen", null], boucle: ["boucle", null], herringbone: ["herringbone", "#b58a5c"], planks: ["planks", "#b58a5c"], "wooden floor": ["planks", "#b58a5c"], vitrified: ["vitrified", "#e9e6df"], terrazzo: ["terrazzo", "#e6ded1"], chequerboard: ["checker", "#2f3133"], checkerboard: ["checker", "#2f3133"], "athangudi": ["pattern_tile", "#9c4a34"], "patterned tiles": ["pattern_tile", "#3f6f78"], terracotta: ["terracotta", "#b3694a"], "terracotta tiles": ["terracotta", "#b3694a"], kota: ["kota", "#8b9582"], "kota stone": ["kota", "#8b9582"], microcement: ["microcement", "#b9b2a7"], "hexagon tiles": ["hexagon", null], "hex tiles": ["hexagon", null], "matt tiles": ["matte_tile", null], "anti skid tiles": ["matte_tile", null], pavers: ["pavers", "#a29a90"], "grass pavers": ["grass_pavers", "#a8a49b"], cobbles: ["cobble", "#77736d"], paint: ["paint", null],
};

export const has = (s: string, w: string) => new RegExp(`(^|[^a-z])${w}($|[^a-z])`).test(s);
/** The first listed word in the text; longer names win over the short ones in them. */
export function pick<T>(s: string, list: Record<string, T>): [string, T] | null {
  for (const k of Object.keys(list).sort((a, b) => b.length - a.length)) if (has(s, k)) return [k, list[k]];
  return null;
}

export function mix(hex: string, to: number, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `#${[16, 8, 0].map((b) => Math.round(((n >> b) & 255) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("")}`;
}
const wantsLighter = (s: string) => /\b(lighter|brighter|bright)\b/.test(s);
const wantsDarker = (s: string) => /\bdarker\b/.test(s);

/** The text without what is being given up: "oak instead of white", "from white to oak". */
const wanted = (s: string) => s.replace(/\b(change|turn|convert) (the )?.+? (to|into) (?=.)/, "").replace(/instead of .*/, "").replace(/\bfrom [a-z ]+? to\b/, "to");
/** The colour asked for; "white" in "white marble" belongs to the stone. */
function colourIn(s: string): [string, string] | null {
  const stone = pick(s, STONES);
  return pick(stone ? s.replace(stone[0], " ") : s, COLOURS);
}

/** Material and colour named in a clause, limited to what this part can be made of. */
function finish(text: string, now: DesignFinish, can: Record<string, string>, dye: string): DesignFinish | null {
  const s = wanted(text);
  const stone = pick(s, STONES);
  const wood = pick(s, WOODS);
  const other = pick(s, OTHER);
  const named = colourIn(s);
  let out = { ...now };
  let hit = false;
  // the wood a floor is made of has its own names
  const as = (m: string) => (m in can ? m : ["walnut", "oak", "teak"].includes(m) && "planks" in can ? "planks" : m === "quartz" && "vitrified" in can ? "vitrified" : m === "tile" && "vitrified" in can ? "vitrified" : null);
  for (const [m, c] of [stone?.[1], wood?.[1], other?.[1]].filter((x): x is [string, string] => !!x)) {
    const k = as(m);
    if (!k) continue;
    out = { material: k, color: c ?? out.color };
    hit = true;
    break;
  }
  for (const [w, m] of [["glossy", "gloss"], ["gloss", "gloss"], ["matte", "matte"], ["matt", "matte"]] as const)
    if (has(s, w) && m in can) [out, hit] = [{ ...out, material: m }, true];
  // "walnut and white": the wood stays wood unless the colour is said of it ("black oak")
  if (named && !(hit && wood && as(wood[1][0]) === out.material && !has(s, `${named[0]} ${wood[0]}`))) {
    // a colour alone on wood or stone means paint or a plain slab in it
    if (!hit && ["walnut", "oak", "teak"].includes(out.material) && dye in can) out.material = dye;
    let c = named[1];
    if (!/^(light|dark|off)/.test(named[0])) c = has(s, "light") || has(s, "pale") ? mix(c, 255, 0.35) : has(s, "dark") || has(s, "deep") ? mix(c, 0, 0.35) : c;
    out.color = c;
    hit = true;
  } else if (!hit && (wantsLighter(s) || wantsDarker(s))) {
    out.color = wantsLighter(s) ? mix(out.color, 255, 0.32) : mix(out.color, 0, 0.32);
    hit = true;
  }
  return hit && (out.material !== now.material || out.color !== now.color) ? out : null;
}

const NO = /\b(no|remove|without|hide|delete|don'?t (want|need|like)|take (away|out|off)|get rid|rid of|avoid|skip|not)\b/;
const say = (f: DesignFinish, names: Record<string, string>) => (names[f.material] ?? f.material).toLowerCase();

/** Style words that pick a ready-made look to begin with. */
const STYLES: [RegExp, string][] = [
  [/italian|walnut|luxur|premium/, "italian-walnut"], [/shaker|cottage|country|sage|farm|green/, "sage-shaker"], [/minimal|white|scandi|simple|clean/, "white-minimal"], [/dark|black|charcoal|brass|gold|bold/, "charcoal-brass"],
  [/japandi|zen/, "japandi"], [/classic|traditional/, "classic"], [/classic|traditional|panel|mould/, "white-walnut"], [/warm|cosy|cozy/, "warm-modern"], [/modern|contemporary/, "warm-modern"], [/palm|tropical/, "palm-beige"], [/arch/, "stone-arch"], [/brick/, "white-brick"], [/dark|luxur/, "dark-luxury"], [/marble/, "walnut-marble"],
];

/** The look to begin with when only words are given. */
export function firstLook(wish: string, group: RoomGroup) {
  const s = wish.toLowerCase();
  const looks = LOOKS.filter((l) => l.room === group);
  const fits = (id: string) => STYLES.filter(([re, x]) => x === id && re.test(s)).length;
  return looks.reduce((a, b) => (fits(b.id) > fits(a.id) ? b : a));
}

/** One sentence about a kitchen, true after every change. */
function kitchenSummary(k: KitchenDesign): string {
  const front = { flat: "", shaker: "framed ", fluted: "fluted " }[k.front];
  const upper = { cabinets: `wall cabinets in ${say(k.upper_finish, SHUTTER_MATERIALS)}`, glass: "lit glass wall cabinets", shelves: "open shelves", mixed: "wall cabinets with open shelves", none: "a free wall above" }[k.upper];
  const handle = { none: "without handles", bar: "with bar handles", knob: "with knobs", edge: "with edge pulls" }[k.handle];
  return `Base cabinets in ${front}${say(k.lower_finish, SHUTTER_MATERIALS)} ${handle}, ${upper}, a worktop in ${say(k.counter, COUNTER_MATERIALS)}.`;
}

const BOXES = /\b(storages?|shelves|shelf|shelfs|box(es)?|cubes?|niches?|cabinets?|cupboards?|racks?|ledges?)\b/;
const SIDE = /\b(left|right|both|either|above|over|top|beside|next to|sides?|around)\b/;

/** Boxes and shelves on the wall at the television, sofa or bed. Gives back the rest of the wish. */
function wallStorage(wish: string, d: Omit<RoomDesign, "room_id">, group: RoomGroup, out: string[], missed: string[]): string {
  const rest: string[] = [];
  for (const sentence of wish.toLowerCase().split(/[.;\n]+/)) {
    const mine: string[] = [];
    const other: string[] = [];
    for (const c of sentence.replace(/television/g, "tv").replace(/\btv (cabinet|cupboard|unit|stand)s?\b/g, "tv").split(/,|\band\b/)) {
      const part = BOXES.test(c) && !/book ?(shelf|case)|shoe|curtain|\bbox (bed|ceiling)/.test(c);
      (part || (SIDE.test(c) && !finishable(c) && !/lamp|light|plant|art\b|painting|table|curtain|panel|sofa (to|in)/.test(c)) ? mine : other).push(c);
    }
    const s = mine.join(" and ");
    const at: StorageDesign["place"] | null = /\btv\b/.test(s) ? "tv" : /\b(sofa|couch)\b/.test(s) ? "sofa" : /\bbed\b/.test(s) ? "bed" : null;
    const old = d.storage ?? [];
    const onWall = /\b(wall[ -]?(mounted |hung )?|floating |hanging )(storage|shelf|shelves|box|boxes|cabinets?|cubes?)\b/.test(s);
    if (!BOXES.test(s) || !((at && SIDE.test(s)) || onWall || (old.length && (/\bstorage\b|boxes|cubes|niches/.test(s) || !d.furniture.some((f) => f.item === "bookshelf"))))) {
      rest.push(sentence);
      continue;
    }
    const sides = new Set<StorageDesign["side"]>();
    if (/\b(above|over|on top)\b/.test(s)) sides.add("above");
    const [left, right] = [/\bleft\b/.test(s), /\bright\b/.test(s)];
    if ((left && right) || /\b(both|either|sides|around)\b/.test(s)) sides.add("both");
    else if (left || right) sides.add(left ? "left" : "right");
    if (/\baround\b/.test(s)) sides.add("above");
    if (!sides.size && /beside|next to|\bside\b/.test(s)) sides.add("right");
    const place: StorageDesign["place"] | null = at ?? (onWall ? "wall" : null);
    const meant = (x: StorageDesign) => (!place || x.place === place) && (!sides.size || sides.has(x.side));
    if (NO.test(s)) {
      const stay = old.filter((x) => !meant(x));
      if (stay.length < old.length) {
        d.storage = stay;
        out.push("Wall storage removed.");
      } else missed.push(sentence.trim());
      rest.push(other.join(","));
      continue;
    }
    if (place && place !== "wall" && !(place === "bed" ? group === "bedroom" : group === "living")) {
      missed.push(sentence.trim());
      continue;
    }
    const near = d.furniture.find((f) => f.item.startsWith(place === "tv" ? "tv-unit" : place === "bed" ? "wardrobe" : "coffee-table"));
    const before = old.find(meant) ?? old[0];
    const base: DesignFinish = before ? { material: before.material, color: before.color } : (near && near.material in STORAGE_MATERIALS ? { material: near.material, color: near.color } : { material: "walnut", color: "#7b5438" });
    const f = finish(s, base, STORAGE_MATERIALS, "paint") ?? { material: base.material, color: base.color };
    const style: StorageDesign["style"] | null = /closed|doors?|cabinet|cupboard/.test(s) ? (/\bopen\b/.test(s) ? "mixed" : "closed") : /cube|separate/.test(s) ? "cubes" : /floating|ledge|boards?/.test(s) || (/shel(f|ves)/.test(s) && !/box|storage|niche/.test(s)) ? "boards" : /open|box|niche|storage/.test(s) ? "open" : null;
    const size: StorageDesign["size"] | null = /\b(small|little|slim|mini)\b/.test(s) ? "small" : /\b(big|large|huge|wide)\b/.test(s) ? "large" : /medium/.test(s) ? "medium" : null;
    const glow = /light(s|ing|ed)?\b(?! (oak|wood|green|blue|grey|gray|pink|brown|walnut|teak))|\bled\b|\blit\b|glow/.test(s);
    const known = old.filter(meant);
    // storage that is there already changes; anything else is new
    if (known.length && (!place || known.length >= sides.size)) {
      d.storage = old.map((x) => (meant(x) ? { ...x, ...f, style: style && !/^storage$/.test(s) && /open|closed|doors?|cube|floating|boards?/.test(s) ? style : x.style, size: size ?? x.size, glow: x.glow || glow } : x));
      out.push(`Wall storage in ${describe(s, f, STORAGE_MATERIALS)}.`);
    } else if (place) {
      const want = sides.size ? [...sides] : (["above"] as const);
      const where = { tv: "the television", sofa: "the sofa", bed: "the bed", wall: "" }[place];
      d.storage = [...old.filter((x) => !(x.place === place && want.some((w) => w === x.side || (w === "both" && x.side !== "above")))), ...want.map((side) => ({ place, side, style: style ?? "open", size: size ?? "small", ...f, second: null, glow: glow || (style ?? "open") !== "closed" }))].slice(0, 6);
      for (const side of place === "wall" ? [] : want) out.push(`Storage ${{ left: "on the left of", right: "on the right of", both: "on both sides of", above: "above" }[side]} ${where}, in ${describe(s, f, STORAGE_MATERIALS)}.`);
      if (place === "wall") out.push(`Storage on a free wall, in ${describe(s, f, STORAGE_MATERIALS)}.`);
    } else {
      rest.push(sentence);
      continue;
    }
    rest.push(other.join(","));
  }
  return rest.join(".");
}

/** `first`: the wish began the design, so its style words were already used. */
export function readWish(wish: string, design: Omit<RoomDesign, "room_id">, group: RoomGroup, first = false): WishAnswer {
  const d = structuredClone(design);
  const changes: string[] = [];
  const missed: string[] = [];
  const already: string[] = [];
  const clauses = (group === "living" || group === "bedroom" ? wallStorage(wish, d, group, changes, missed) : wish)
    .toLowerCase()
    .replace(/\bshelf'?s\b|\bshelfs\b/g, "shelves").replace(/colou?rs?\b/g, "colour").replace(/collou?r|\bcolor/g, "colour").replace(/\bmarbel|marbal\b/g, "marble").replace(/counter[ -]?tops?|work ?tops?|\bslab\b|platform/g, "worktop").replace(/cup ?boards?|shutters?|cabinates?|cabnets?|cabinet\b/g, "cabinets")
    .replace(/\b(?:replace|swap|exchange) (.+?) (?:with|by|for) ([^,;.]+)/g, "$2 instead of $1")
    .replace(/\bprefer (.+?) (?:over|to|than) (\w+)(?: for (?:the )?(\w+))?/g, "$1 $3 instead of $2")
    // where something is, not what it is about
    .replace(/(tiles?|bricks?|marble|granite|quartz|stone|wall|splash|backsplash|paint) (above|over|behind) (the )?(worktop|hob|stove|counter|sink)s?/g, "$1 splash").replace(/(above|over) (the )?(worktop|hob|stove|counter|sink)s?/g, "")
    // "leave the rest" is what happens anyway; "nothing except X" means only X
    .replace(/(,|\band\b)?\s*\b(leave|keep) (everything|all|the rest|rest)\b[^,;.]*/g, "").replace(/\bnothing( else)? (except|but|other than|apart from)( for)?\b/g, "only")
    .replace(/\b(base|lower|bottom|wall|upper|top|hanging|overhead) units?\b/g, "$1 cabinets").replace(/\blaminates?\b/g, "cabinets")
    // "olive light green" is a light olive green
    .replace(/\b(\w+) (light|dark|pale|deep) (green|blue|grey|gray|pink|brown)\b/g, (w, a: string, b: string, c: string) => (`${a} ${c}` in COLOURS ? `${b} ${a} ${c}` : w))
    .replace(/\bgolden\b/g, "gold").replace(/\buppers\b/g, "upper cabinets").replace(/\blowers\b/g, "lower cabinets").replace(/\b(less|not( so| too)?|non|no)[ -](glossy?|shiny)\b/g, "matte").replace(/\bshiny\b/g, "glossy").replace(/\bcabinets (?=light)/g, "cabinets strip ")
    .replace(/\b(no|without( any)?) changes?\b( (to|in|on|for))?/g, "don't change").replace(/\b(don'?t|do not|never) (like|love)\b/g, "dislike").replace(/\bdo not\b|\bdont\b/g, "don't")
    // "navy lower and white upper cabinets", "navy below and white above"
    .replace(/\b(lower|base|bottom|upper|top|wall)(?= and [a-z ]*\b(lower|base|bottom|upper|top|wall) cabinets)/g, "$1 cabinets")
    .replace(SHADE_AT, (_, shade: string, where: string) => (group === "kitchen" ? `${shade} ${/above|top/.test(where) ? "wall" : "base"} cabinets` : _))
    .split(/[,;.\n]+|\band then\b|\bbut\b|\balso\b|\band (?=(?:the |a |an |add |make |change |remove |open |no )|[a-z ]*(?:cabinets|worktop|shelves|wall|floor|tiles|handles|knobs|island|light|splash|backsplash|splashback|chimney|ceiling|curtains?|blinds?|cushions?|wardrobe|sofa|bed|rug|carpet)\b)|\band (?=[a-z ]*(?:combination|combo|contrast)\b)|\bwith\b/)
    .map((c) => c.trim())
    .filter((c) => /[a-z]/.test(c));
  const added = new RegExp("\\bwith (?:a |an |some )?([^,;.]+)").exec(wish.toLowerCase())?.[1];
  let topic = "";
  let disliked = "";
  for (const raw of clauses) {
    const before = changes.length + already.length;
    // "everything except …" needs a judgement this reader does not make: do nothing rather than the wrong thing
    if (/\b(except|apart from|other than|besides|unless)\b/.test(raw)) {
      missed.push(raw);
      break;
    }
    // what must stay as it is
    if (/\b(don'?t|never|without) (touch|change|chang|alter|remove|disturb|modify)/.test(raw) || (/\b(keep|leave|same)\b/.test(raw) && (/\b(as (it|they) (is|are|was|were)|as is|same|unchanged|alone)\b/.test(raw) && !/same (as|like) (the )?\w/.test(raw) || !finishable(raw) && /\b(keep|leave)\b/.test(raw)))) continue;
    if (/dislike|\b(looks?|is|are) (\w+ )?(bad|ugly|boring|old|dull|cheap|dirty)\b/.test(raw)) {
      const named = pick(raw, STONES) ?? pick(raw, WOODS);
      topic = raw.match(PARTS)?.[0] ?? (group === "kitchen" && named ? (named[0] in STONES ? "worktop" : "cabinets") : topic);
      disliked = raw;
      continue;
    }
    // "make it darker" goes on about the part named last
    const s = topic && !PARTS.test(raw) ? (/\b(it|them|these|those|this|that)\b/.test(raw) ? raw.replace(/\b(it|them|these|those|this|that)\b/, topic) : `${raw} ${topic}`) : raw;
    // "… with white combination": the second colour goes on the wall cabinets
    if (d.kitchen && group === "kitchen") kitchen(TWO.test(raw) && /cabinets|kitchen|colour/.test(topic || "cabinets") ? `${raw} wall cabinets` : s, d.kitchen, changes, already);
    // "… with a shoe cabinet" asks for one
    room(added && added.startsWith(raw.replace(/^(a|an|some) /, "").replace(/cabinets$/, "")) ? `with ${s}` : s, d, group, changes, already);
    const part = raw.match(PARTS)?.[0];
    if (part) topic = part;
    if (changes.length + already.length === before && !/^(please|thanks?|thank you|i (want|need|like)( it)?|make it( nice)?|the kitchen|kitchen|(a )?(two|dual)[ -]tone( kitchen)?|(thanks|please) .{0,12}|only|hi|hello|can you|could you)$/.test(raw) && !(first && (STYLES.some(([re]) => re.test(raw)) || /modern|kitchen|room|entrance|passage|warm|calm|cosy|cozy/.test(raw)))) missed.push(raw);
  }
  // a tall unit that matched the base cabinets goes along when both rows are changed
  const [was, is] = [design.kitchen, d.kitchen];
  const eq = (a: DesignFinish, b: DesignFinish) => a.material === b.material && a.color === b.color;
  if (was && is && !eq(was.lower_finish, is.lower_finish) && !eq(was.upper_finish, is.upper_finish) && eq(was.tall_finish, is.tall_finish) && eq(was.tall_finish, was.lower_finish)) {
    is.tall_finish = { ...is.lower_finish };
    if (is.tall) changes.push("Tall unit matching the base cabinets.");
  }
  // a dislike without saying what to have instead
  if (disliked && !changes.length) missed.push(disliked);
  if (changes.length && d.kitchen && group === "kitchen") d.summary = kitchenSummary(d.kitchen);
  return { design: d, changes: [...new Set(changes)], already: already.length > 0, missed };
}

const TWO = /\b(combination|combo|contrast)\b/;
const SHADE_AT = new RegExp(`\\b((?:(?:light|dark|matte|glossy) )?(?:${[...Object.keys(COLOURS), ...Object.keys(WOODS)].sort((a, b) => b.length - a.length).join("|")})) (above|below|on top|at the top|at the bottom|on the bottom)\\b(?! (?:the|of|cabinets|worktop))`, "g");
const PARTS = /(base|lower|bottom|wall|upper|top|hanging|overhead|tall) cabinets|cabinets|lofts?|worktop|counters?|splash(back)?|backsplash|tiles|shelves|shelf|racks?|handles?|knobs?|tap|faucet|island|chimney|hood|appliances|fridge|oven|walls?|floor(ing)?|ceiling|curtains?|blinds?|sofa|bed|wardrobe|rug|carpet|tv unit|table|armchairs?|cushions?|tall unit|plants?|lamps?|lights\b|lighting|chandelier|nightstand|fan\b/;

function kitchen(s: string, k: KitchenDesign, out: string[], same: string[]) {
  const off = NO.test(s);
  const set = <K extends keyof KitchenDesign>(key: K, v: KitchenDesign[K], text: string) => {
    if (k[key] !== v) {
      k[key] = v;
      out.push(text);
    } else same.push(text);
  };
  // what hangs on the wall
  const shelves = /\b(shelves|shelf|racks?)\b/.test(s);
  if (/glass (door|cabinets?|front|unit)|glass/.test(s) && /cabinet|door|unit|wall|upper/.test(s)) set("upper", off ? "cabinets" : "glass", off ? "Closed wall cabinets instead of glass." : "Wall cabinets now have lit glass doors.");
  else if (shelves && !/wall art/.test(s)) {
    if (off || /close|cover|doors? on/.test(s)) set("upper", "cabinets", "Closed wall cabinets instead of open shelves.");
    else if ((/cabinets/.test(s) && !/instead|remove|(to|into|with|by) (some )?(open )?(\w+ )?(shelves|shelf|racks)/.test(s)) || /\b(some|few|one|part)\b/.test(s)) set("upper", "mixed", "Wall cabinets with a stretch of open shelves.");
    else if (/open|add|change|replace|want|instead|make|only/.test(s) || finishable(s) || k.upper === "shelves") {
      // some boards are there already: only their finish is meant
      if (k.upper === "mixed" && finishable(s) && !/only|instead|replace|all/.test(s)) {
        const v = finish(s, k.upper_finish, SHUTTER_MATERIALS, "matte");
        if (v) { k.upper_finish = v; out.push(`Shelves and wall cabinets in ${describe(s, v, SHUTTER_MATERIALS)}.`); }
        return;
      }
      // boards look best in wood until another colour is asked for
      if (k.upper !== "shelves" && !(k.upper_finish.material in WOODEN)) k.upper_finish = { material: "oak", color: "#b58a5c" };
      set("upper", "shelves", "Open shelves on the wall.");
    }
    if (k.upper === "shelves" && finishable(s) && !/cabinets/.test(s)) {
      const v = finish(s, k.upper_finish, SHUTTER_MATERIALS, "matte");
      if (v) { k.upper_finish = v; out.push(`Shelves in ${describe(s, v, SHUTTER_MATERIALS)}.`); }
    }
  } else if (/\bclosed? cabinets|no glass|remove (the )?glass/.test(s)) set("upper", "cabinets", "Closed wall cabinets.");
  else if (off && /(wall|upper|top|hanging|overhead) cabinets/.test(s)) set("upper", "none", "The wall above the worktop is left free.");
  if (/(to|till|until|upto|up to) (the )?(ceiling|roof|top)|full height/.test(s)) set("to_ceiling", true, "Wall cabinets now reach the ceiling.");
  // shape
  for (const [re, v, t] of [[/\bl[ -]?shape/, "l", "an L"], [/\bu[ -]?shape/, "u", "a U"], [/parallel|galley/, "parallel", "two facing rows"], [/straight|one wall|single wall/, "straight", "one row"]] as const) if (re.test(s)) set("layout", v, `The kitchen is laid out as ${t}, where the room allows it.`);
  if (/island|breakfast (counter|bar)/.test(s) && !finishable(s)) set("island", !off, off ? "The island is gone." : "An island with bar stools, where there is room to walk around it.");
  if (/(tall|oven|pantry|microwave) (unit|cabinets?|tower)|built[- ]?in (oven|microwave)/.test(s) && !finishable(s)) set("tall", !off, off ? "The tall oven unit is gone." : "A tall unit with oven and microwave.");
  // shutters and handles
  if (/shaker|framed|panel(led)? (door|cabinets|design)/.test(s)) set("front", "shaker", "Framed shaker shutters.");
  else if (/fluted|ribbed|reeded/.test(s)) set("front", "fluted", "Fluted shutters.");
  else if (/\b(flat|plain) (cabinets|door|front)/.test(s)) set("front", "flat", "Flat shutters.");
  if (/handle ?less|(no|without|remove) (the )?(handles?|knobs?)/.test(s)) set("handle", "none", "No handles; the shutters open with a finger groove.");
  else if (/knobs?/.test(s)) set("handle", "knob", "Knobs on the shutters.");
  else if (/bar handles?|long handles?/.test(s) || (/handles?/.test(s) && k.handle === "none")) set("handle", "bar", "Bar handles on the shutters.");
  // black is also a colour of cabinets, so another metal goes first
  const metal = pick(wanted(s).replace(/\bblack\b/, (w) => (/gold|brass|copper|bronze|chrome|steel|silver|nickel/.test(wanted(s)) ? "" : w)), METALS);
  if (metal && (/handles?|knobs?|tap|faucet|metal|hardware|fittings|lamps?|accents?/.test(s) || (metal[0] !== "black" && (/kitchen/.test(s) || !!pick(/instead of (.*)/.exec(s)?.[1] ?? "", METALS))))) set("metal", metal[1], `${metal[0][0].toUpperCase()}${metal[0].slice(1)} for the handles, tap and lamps.`);
  // hood and appliances
  if (/chimney|hood/.test(s)) {
    if (/hidden|hide|conceal|built/.test(s)) set("hood", "hidden", "The chimney is hidden in a wall cabinet.");
    else if (/box/.test(s)) set("hood", "box", "The chimney is boxed in.");
    else if (/steel|show|visible|normal/.test(s)) set("hood", "chimney", "A visible chimney above the hob.");
  }
  if (/appliances?|oven|fridge|refrigerator|chimney|hood/.test(s)) for (const v of ["black", "white", "steel"] as const) if (has(s, v)) set("appliance", v, `${v[0].toUpperCase()}${v.slice(1)} appliances.`);
  if (/(under|below)[- ](the )?(cabinets|shelves|shelf)|strip light|led/.test(s)) set("glow", !off, off ? "No light strips under the wall units." : "Light strips under the wall units.");
  // one part the same as another
  const twin = /same (?:as|like)|match(?:ing|es)?(?: with)?|like/.exec(s);
  if (twin && !finishable(s)) {
    const at = (t: string): Part | null => (/splash|tiles/.test(t) ? "splash" : /worktop/.test(t) ? "counter" : /(wall|upper|top) cabinets/.test(t) ? "upper_finish" : /tall/.test(t) ? "tall_finish" : /(base|lower|bottom) cabinets/.test(t) ? "lower_finish" : null);
    const [to, from] = [at(s.slice(0, twin.index)), at(s.slice(twin.index))];
    const can = to === "splash" ? SPLASH_MATERIALS : to === "counter" ? COUNTER_MATERIALS : SHUTTER_MATERIALS;
    if (to && from && to !== from && k[from].material in can) {
      k[to] = { ...k[from] };
      out.push(`${{ splash: "The wall above the worktop", counter: "Worktop", upper_finish: "Wall cabinets", tall_finish: "Tall unit", lower_finish: "Base cabinets" }[to]} in ${say(k[to], can)}, matching.`);
      return;
    }
  }
  if (/\blofts?\b/.test(s)) {
    if (off) set("to_ceiling", false, "No loft cabinets.");
    else {
      const v = finish(s, k.loft_finish ?? k.upper_finish, SHUTTER_MATERIALS, "matte");
      if (v || !k.to_ceiling) out.push(v ? `Loft cabinets in ${describe(s, v, SHUTTER_MATERIALS)}.` : "Loft cabinets up to the ceiling.");
      else same.push("loft");
      k.to_ceiling = true;
      if (v) k.loft_finish = v;
    }
    return;
  }
  // colours
  const dye = (key: "lower_finish" | "upper_finish" | "tall_finish", f: string, name: string) => {
    const v = finish(f, k[key], SHUTTER_MATERIALS, "matte");
    if (v) { k[key] = v; out.push(`${name} in ${describe(f, v, SHUTTER_MATERIALS)}.`); }
    else if (finishable(f)) same.push(name);
  };
  const plain = s.replace(/(up )?(to|till|until) (the )?(ceiling|roof)|(handles?|knobs?|tap|worktop|tiles|splash|backsplash)/g, "");
  if (/worktop|counters?\b/.test(s)) {
    const v = finish(s, k.counter, COUNTER_MATERIALS, "quartz");
    if (v) { k.counter = v; out.push(`Worktop in ${describe(s, v, COUNTER_MATERIALS)}.`); }
  } else if (/splash|tiles?|dado/.test(s) && !/floor/.test(s)) {
    const v = finish(s, k.splash, SPLASH_MATERIALS, "tile");
    if (v) { k.splash = v; out.push(`The wall above the worktop in ${describe(s, v, SPLASH_MATERIALS)}.`); }
  } else if (!/handles?|knobs?|tap|faucet|chimney|hood|appliance|\bfloor|curtain|blind|\blight\b(?! (green|blue|grey|gray|wood|oak))|ceiling (?!cabinets)/.test(plain) && !(shelves && !/cabinets/.test(s))) {
    if (/(base|lower|bottom) cabinets/.test(s)) dye("lower_finish", plain, "Base cabinets");
    else if (/(wall|upper|top|hanging|overhead) cabinets/.test(s)) dye("upper_finish", plain, "Wall cabinets");
    else if (/tall|oven|pantry/.test(s)) dye("tall_finish", plain, "Tall unit");
    else if (/island/.test(s)) dye("lower_finish", plain, "Island and base cabinets");
    else if (!PARTS.test(s) && pick(s, STONES)) {
      // a stone alone can only be the worktop
      const v = finish(s, k.counter, COUNTER_MATERIALS, "quartz");
      if (v) { k.counter = v; out.push(`Worktop in ${describe(s, v, COUNTER_MATERIALS)}.`); }
      else same.push("Worktop");
    } else if (!PARTS.test(s) && pick(s, WOODS) && !/kitchen/.test(s)) {
      // "make the wood lighter", "oak instead of walnut": what is wood now
      for (const [key, name] of [["lower_finish", "Base cabinets"], ["tall_finish", "Tall unit"], ["upper_finish", "Wall cabinets"]] as const)
        if (k[key].material in WOODEN) {
          const v = wantsLighter(s) || wantsDarker(s) ? { ...k[key], color: mix(k[key].color, wantsLighter(s) ? 255 : 0, 0.32) } : finish(s, k[key], SHUTTER_MATERIALS, "matte");
          if (v) { k[key] = v; out.push(`${name} in ${wantsLighter(s) ? "lighter wood" : wantsDarker(s) ? "darker wood" : describe(s, v, SHUTTER_MATERIALS)}.`); }
        }
    } else if (/cabinets|kitchen|\bit\b|everything|colour|\b(matte?|gloss|glossy)\b/.test(s) && !/\bwalls?\b/.test(s)) {
      const w = wanted(plain);
      const [wood, colour, stone] = [pick(w, WOODS)?.[0], colourIn(w)?.[0], pick(w, STONES)?.[0]];
      // a stone named for the whole kitchen is its worktop
      if (stone && !/cabinets/.test(s)) {
        const v = finish(stone, k.counter, COUNTER_MATERIALS, "quartz");
        if (v) { k.counter = v; out.push(`Worktop in ${describe(stone, v, COUNTER_MATERIALS)}.`); }
        else same.push("Worktop");
      }
      if (wood && colour && !has(w, `${colour} ${wood}`)) {
        // two tones: the one named first below, the other above
        const [low, up] = w.indexOf(colour) < w.indexOf(wood) ? [colour, wood] : [wood, colour];
        dye("lower_finish", low, "Base cabinets");
        dye("tall_finish", low, "Tall unit");
        dye("upper_finish", up, "Wall cabinets");
        return;
      }
      dye("lower_finish", plain, "Base cabinets");
      dye("tall_finish", plain, "Tall unit");
      dye("upper_finish", plain, "Wall cabinets");
      if (finishable(plain)) delete k.loft_finish;
    }
  }
}
type Part = "splash" | "counter" | "upper_finish" | "tall_finish" | "lower_finish";
const WOODEN: Record<string, 1> = { walnut: 1, oak: 1, teak: 1 };
const finishable = (text: string) => finishWords(wanted(text));
const finishWords = (s: string) => !!(pick(s, COLOURS) ?? pick(s, WOODS) ?? pick(s, STONES)) || wantsLighter(s) || wantsDarker(s) || /\b(matte?|gloss|glossy)\b/.test(s);
const describe = (text: string, f: DesignFinish, names: Record<string, string>) => {
  const s = wanted(text);
  const wood = pick(s, WOODS)?.[0];
  const named = colourIn(s)?.[0];
  const c = named && !(f.material in WOODEN && wood && !has(s, `${named} ${wood}`)) ? named : undefined;
  const stone = pick(s, STONES);
  if (stone && !c && stone[1][0] === f.material) return stone[0];
  const m = say(f, names);
  if (c && m === "painted") return !/^(light|dark|off)/.test(c) && /\b(light|pale|dark|deep)\b/.test(s) ? `${/\b(light|pale)\b/.test(s) ? "light" : "dark"} ${c}` : c;
  if (!c && (wantsLighter(s) || wantsDarker(s))) return `a ${wantsLighter(s) ? "lighter" : "darker"} shade`;
  return c && !m.includes(c) ? `${c} ${m}` : m;
};

function room(text: string, d: Omit<RoomDesign, "room_id">, group: RoomGroup, out: string[], same: string[]) {
  const s = /\bbehind (the )?(tv|bed|sofa)\b/.test(text) && !/\bwalls?\b/.test(text) || (/wallpaper/.test(text) && !/\bwalls?\b/.test(text)) ? `wall ${text}` : text;
  const off = NO.test(s);
  // the room as a whole
  if (!d.kitchen && /\b(room|it|everything|whole)\b/.test(s) && !PARTS.test(s) && (wantsLighter(s) || wantsDarker(s))) {
    d.wall = { ...d.wall, color: mix(d.wall.color, wantsLighter(s) ? 255 : 0, 0.32) };
    out.push(`Walls in a ${wantsLighter(s) ? "lighter" : "darker"} shade.`);
  }
  if (/\bwalls?\b/.test(s) && !/wall (cabinets|unit|light|art|shelves|shelf)|tiles/.test(s) && !(d.kitchen && /behind|above/.test(s))) {
    const place = /\btv\b/.test(s) ? "tv" : /\bbed\b/.test(s) ? "bed" : /sofa/.test(s) ? "sofa" : d.feature.place !== "none" ? d.feature.place : group === "bedroom" ? "bed" : group === "living" ? "tv" : "none";
    const panels = /panel|mould/.test(s);
    const feature = (panels || /feature|accent|highlight|(tv|bed|sofa) wall|behind/.test(s) || (/(change|remove|replace) .*wallpaper/.test(s) && d.feature.material === "wallpaper")) && place !== "none";
    if (feature && place !== d.feature.place) d.feature = { ...d.feature, place, ...(d.feature.place === "none" ? { color: d.wall.color } : {}) };
    if (feature && panels) {
      const style = /mould|classic/.test(s) || d.feature.style === "moulding" ? "moulding" : "panels";
      if (d.feature.style === style) same.push("panels");
      else { d.feature = { ...d.feature, style }; out.push("Panels on the feature wall."); }
    }
    const unit = d.furniture.find((f) => f.item === "tv-unit");
    const slab = feature && place === "tv" ? pick(wanted(s), STONES) : null;
    if (feature && place === "tv" && unit?.style === "wall" && finishable(s)) {
      // the unit that covers the whole wall makes way for the new one
      unit.style = "floating";
      out.push("A slim wall-hung TV unit, so the wall behind it shows.");
      if (slab) d.feature = { place, style: "fluted", material: unit.material, color: unit.color, centre: { material: "marble_white", color: "#e9e6e1" }, glow: true };
    }
    if (slab && d.feature.centre) {
      const c = finish(s, { material: "", color: "" }, WALL_MATERIALS, "paint");
      if (c && c.material === d.feature.centre.material && slab[0] === "marble") same.push("feature");
      else if (c) { d.feature = { ...d.feature, centre: c }; out.push(`Behind the television: ${describe(s, c, WALL_MATERIALS)}.`); }
      return;
    }
    const v = finish(s, feature ? d.feature : d.wall, WALL_MATERIALS, "paint");
    if (v && feature) { d.feature = { ...d.feature, ...v, ...(d.feature.style === "mural" && v.material !== "wallpaper" ? { style: "plain" as const } : {}) }; out.push(`Feature wall in ${describe(s, v, WALL_MATERIALS)}.`); }
    else if (v) { d.wall = v; out.push(`Walls in ${describe(s, v, WALL_MATERIALS)}.`); }
    else if (finishable(s)) same.push("walls");
  }
  // the whole room in a wood and a colour: "calm bedroom in beige and oak"
  if (!d.kitchen && /\b(room|bedroom|living|hall|entrance|entry|passage|foyer|lobby)\b.* in /.test(s) && !PARTS.test(s.replace(/\bbed(?=room)/, "")) && !off) {
    const colour = colourIn(s.replace(/\b(light|dark) (oak|wood|walnut|teak)/g, "$2"));
    const wood = pick(s, WOODS);
    if (colour) {
      d.wall = { ...finish(colour[0], d.wall, WALL_MATERIALS, "paint") ?? d.wall };
      out.push(`Walls in ${colour[0]}.`);
    }
    if (wood) {
      const [name, [material, color]] = wood;
      let pieces = 0;
      for (const f of d.furniture) if (f.material in WOODEN && DESIGN_ITEMS[f.item]?.materials.includes(material)) { f.material = material; f.color = color; pieces++; }
      if (d.feature.material in WOODEN) d.feature = { ...d.feature, material, color };
      // a passage has little furniture, so the panelling carries the wood
      if (group === "entry" && !colour) { d.wall = { material, color }; out.push(`Walls in ${name}.`); }
      if (pieces) out.push(`Furniture in ${name}.`);
    }
  }
  if (/floor/.test(s)) {
    const v = finish(s, d.floor ?? { material: "vitrified", color: "#e9e6df" }, FLOOR_MATERIALS, "vitrified");
    if (v) { d.floor = v; out.push(`Floor in ${describe(s, v, FLOOR_MATERIALS)}.`); }
  }
  if (/ceiling/.test(s) && !/to (the )?ceiling/.test(s)) {
    if (/flat|plain/.test(s) || off) { d.ceiling = { ...d.ceiling, style: "plain", glow: false }; out.push("Flat ceiling."); }
    else if (/coffer|slat|rafter|beam|floating|light lines|profile light/.test(s)) {
      const style = /coffer/.test(s) ? "coffer" : /slat|rafter/.test(s) ? "slats" : /beam/.test(s) ? "beams" : /floating/.test(s) ? "panel" : "lines";
      const wood = pick(s, WOODS)?.[1];
      d.ceiling = { ...d.ceiling, style, glow: style !== "beams", ...(wood ? { finish: { material: wood[0], color: wood[1] } } : {}) };
      out.push(`${CEILING_STYLES[style]}.`);
    }
    else if (/cove|false|hidden light|round|tray/.test(s)) { d.ceiling = { ...d.ceiling, style: /round/.test(s) ? "round" : /tray/.test(s) ? "tray" : "cove", glow: true }; out.push("False ceiling with hidden light."); }
  }
  if (/warm(er)? (light|white)|light.*warm/.test(s)) { d.light = { ...d.light, tone: "warm" }; out.push("Warm light."); }
  else if (/(cool|white|day) ?light|light.*cool/.test(s) && !/strip/.test(s)) { d.light = { ...d.light, tone: "cool" }; out.push("Cool, white light."); }
  if (/pendant|hanging (light|lamp)/.test(s)) { d.light = { ...d.light, fixture: off ? "none" : "pendant" }; out.push(off ? "No hanging lamp." : "A hanging lamp."); }
  else if (/chandelier|jhumar/.test(s)) { d.light = { ...d.light, fixture: off ? "none" : "chandelier" }; out.push(off ? "No chandelier." : "A chandelier."); }
  if (/curtains?|blinds?|drapes|sheers?/.test(s)) {
    const c = pick(s, COLOURS);
    const style = off ? "none" : /wood|slat|venetian/.test(s) ? "slats" : /blind/.test(s) ? "blinds" : /sheer/.test(s) ? "sheer" : c || /add/.test(s) ? (["none", "slats", "blinds"].includes(d.curtain.style) ? "drapes" : d.curtain.style) : d.curtain.style;
    const color = c?.[1] ?? (wantsLighter(s) || wantsDarker(s) ? mix(d.curtain.color, wantsLighter(s) ? 255 : 0, 0.32) : d.curtain.color);
    if (style !== d.curtain.style || color !== d.curtain.color) { d.curtain = { style: style as typeof d.curtain.style, color }; out.push(off ? "No curtains." : `${style === "blinds" ? "Blinds" : style === "slats" ? "Wooden slats" : "Curtains"}${c ? ` in ${c[0]}` : color !== d.curtain.color ? "" : wantsLighter(s) ? " in a lighter shade" : wantsDarker(s) ? " in a darker shade" : ""}.`); }
  }
  if (/cushions?|pillows?/.test(s)) {
    const c = pick(s, COLOURS);
    if (c) { d.accent = c[1]; out.push(`Cushions in ${c[0]}.`); }
  }
  // furniture: "green velvet sofa", "remove the rug", "add a plant"
  const words: [RegExp, string][] = [[/sofa|couch/, "sofa"], [/\bbed\b|headboard/, "bed-"], [/wardrobe|almirah|closet/, "wardrobe"], [/rug|carpet/, "rug"], [/tv unit|tv cabinet/, "tv-unit"], [/coffee table|cent(er|re) table/, "coffee-table"], [/armchairs?|\bchairs?\b/, "armchair"], [/plants?/, "potted-plant"], [/painting|wall art|picture/, "wall-art"], [/floor lamp/, "floor-lamp"], [/book ?(shelf|case)|\b(shelf|shelves|racks?)\b/, "bookshelf"], [/dress(er|ing)/, "dresser"], [/shoe (rack|cabinets?)/, "shoe-rack"], [/bedside|night ?stand|side tables?/, "nightstand"], [/pouf|ottoman/, "pouf"], [/\bfan\b/, "ceiling-fan"]];
  const about = s.replace(/behind (the )?(tv|bed|sofa)( unit)?|\b(tv|bed|sofa) wall\b/, "");
  for (const [re, id] of words) {
    if (!re.test(about) || (id === "armchair" && /sofa/.test(s)) || (id === "bookshelf" && /shoe|wall (shelf|shelves)/.test(s))) continue;
    const i = d.furniture.findIndex((f) => f.item.startsWith(id));
    const info = DESIGN_ITEMS[d.furniture[i]?.item ?? (id === "sofa" ? "sofa-3" : id === "bed-" ? "bed-queen" : id)];
    if (!info || !info.rooms.includes(group)) continue;
    if (off) {
      if (i >= 0) { d.furniture.splice(i, 1); out.push(`${info.name} removed.`); }
      continue;
    }
    if (i >= 0 && /add|^with |include/.test(s) && !finishable(s)) same.push(info.name);
    if (i < 0) {
      if (!/add|want|need|put|place|include|^with /.test(s)) continue;
      const key = Object.keys(DESIGN_ITEMS).find((x) => DESIGN_ITEMS[x] === info)!;
      d.furniture.push({ item: key, count: 1, style: Object.keys(info.styles)[0], material: info.materials[0], color: "#c9bca8" });
      out.push(`${info.name} added, if there is a free place for it.`);
    }
    const f = d.furniture[i < 0 ? d.furniture.length - 1 : i];
    const two = TWO.test(s) ? colourIn(s) : null;
    if (two && info.second) {
      f.second = two[1];
      out.push(`${info.name}: ${info.second.toLowerCase()} in ${two[0]}.`);
      continue;
    }
    const can = Object.fromEntries(info.materials.map((m) => [m, FURNITURE_MATERIALS[m]]));
    const v = finish(s, { material: f.material, color: f.color }, can, "paint");
    if (v) {
      // shutters of a wardrobe, headboard of a bed: the colour you see
      if (info.second && f.second && f.item !== "bookshelf" && !pick(s, WOODS)) f.second = v.color;
      else Object.assign(f, v);
      out.push(`${info.name} in ${describe(s, v, can)}.`);
    }
  }
}
