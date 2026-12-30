"use client";
// The concept panel: show a picture or say what you would like, see it in the
// real room, ask for changes in your own words, go back to any version, then
// keep one. Pictures and free wording are read by Claude; simple wishes also
// work without it.
import { comboOf, paint } from "@/lib/trends/combos";
import { trendOf } from "@/lib/trends/designs";
import { recipeFor } from "@/lib/trends/showroom";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Check, ChevronDown, ImagePlus, Info, Loader2, SlidersHorizontal, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import type { FloorPlan, ProjectIntake, RoomDesign } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { pointInPolygon, polygonArea } from "@/lib/geometry";
import { GROUP_NAME, type Look, LOOKS, type RoomGroup, applyDesign, canDesign, designOf, groupOf, removeDesign, tidyDesign } from "@/lib/design/room-design";
import { usualPieces } from "@/lib/design/auto-furnish";
import { changedPiece, sketchOf } from "@/lib/design/arrange-custom";
import { yawOf } from "./walk-nav";
import { VIDEO, photo, picture, small, videoFrames, type ReferencePicture } from "@/lib/design/reference-pictures";
import { firstLook, readWish } from "@/lib/design/wish-reader";
import { Button } from "@/components/ui/button";
import { CostChange } from "./design-cost";
import { type Change, DesignList } from "./design-list";
import type { WalkNav } from "./walk-nav";

export interface Draft {
  planId: string;
  design: RoomDesign;
}

const MAX = 6;

/** One step of the concept: what was asked, what came of it, how it looked. */
interface Version {
  id: number;
  design: RoomDesign;
  name: string;
  /** The customer's words. */
  asked?: string;
  pictures: ReferencePicture[];
  changes: string[];
  missed: string[];
  ideas: string[];
  /** Small picture of the room, taken once it is on screen. */
  thumb?: string;
  /** Changed by hand; further changes join it. */
  hand?: boolean;
  /** Claude has read it from pictures, so it can be compared with them. */
  read?: boolean;
}
interface Session {
  versions: Version[];
  at: number;
  serial: number;
}
/** What was tried in each room, kept while the page is open. */
const sessions = new Map<string, Session>();

const EXAMPLES: Record<RoomGroup, { first: string[]; next: string[] }> = {
  kitchen: {
    first: ["Italian kitchen in walnut and white marble", "Sage green cabinets with brass handles", "Simple white kitchen with black worktop"],
    next: ["Change the wall cabinets to open shelves", "Make the base cabinets navy blue", "Black granite worktop", "White brick tiles above the worktop"],
  },
  living: {
    first: ["Warm modern living room with marble TV wall", "Calm Japandi room in light oak", "Dark and luxurious with brass"],
    next: ["Make the sofa olive green", "Wooden floor", "Lighter walls", "Remove the rug"],
  },
  bedroom: {
    first: ["Calm bedroom in beige and oak", "Classic bedroom with panelled walls", "Dark, hotel-like bedroom"],
    next: ["White wardrobe shutters", "Navy blue headboard", "Warm light", "Darker floor"],
  },
  entry: {
    first: ["Welcoming entrance with a shoe cabinet", "White brick entrance", "Entrance in teak"],
    next: ["Light grey walls", "Marble floor", "Add a plant"],
  },
  other: {
    first: ["Light and simple, easy to clean", "Warm stone with soft light", "Dark and elegant"],
    next: ["Lighter walls", "Marble floor", "Warm light"],
  },
};

const lookColours = (d: Look["design"]) =>
  d.kitchen
    ? [d.kitchen.lower_finish.color, d.kitchen.upper_finish.color, d.kitchen.counter.color, d.kitchen.splash.color, d.kitchen.metal, d.floor!.color]
    : [d.wall.color, d.feature.color, d.floor!.color, d.furniture[0]?.color ?? d.accent, d.furniture[1]?.second ?? d.accent];

export function Bubble({ v, last, busy, onIdea, onCompare }: { v: Pick<Version, "asked" | "pictures" | "changes" | "missed" | "ideas">; last: boolean; busy: boolean; onIdea: (t: string) => void; onCompare?: () => void }) {
  return (
    <div className="space-y-2" data-answer>
      {(v.asked || v.pictures.length > 0) && (
        <div className="ml-8 rounded-xl rounded-br-sm bg-primary-soft px-3 py-2 text-primary-soft-foreground">
          {v.pictures.length > 0 && (
            <div className="mb-1.5 flex flex-wrap gap-1 last:mb-0">
              {v.pictures.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element -- a local object URL
                <img key={p.id} src={p.url} alt={p.name} className="h-14 rounded-md object-cover" />
              ))}
            </div>
          )}
          {v.asked}
        </div>
      )}
      <div className="space-y-1.5">
        {v.changes.map((c, i) => (
          <p key={i} className="flex gap-1.5">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" /> {c}
          </p>
        ))}
        {v.missed.map((c, i) => (
          <p key={i} className="flex gap-1.5 rounded-md bg-muted px-2 py-1.5">
            <Info className="mt-0.5 size-3.5 shrink-0 text-warning" /> {c}
          </p>
        ))}
        {last && onCompare && (
          <button type="button" disabled={busy} onClick={onCompare} className="flex items-center gap-1 text-primary hover:underline disabled:opacity-60" title="Claude looks at the result next to your pictures and corrects what differs">
            <Sparkles className="size-3.5" /> Bring it closer to my picture
          </button>
        )}
        {last && v.ideas.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {v.ideas.map((t) => (
              <button key={t} type="button" disabled={busy} onClick={() => onIdea(t)} className="rounded-full border px-2.5 py-1 text-left text-[11px] transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DesignPanel({
  nav,
  plan,
  plans,
  shownPlans,
  intake,
  projectId,
  drafts,
  setDraft: putDraft,
  onKeep,
  onClose,
  shot,
  clear,
  first,
  trend,
  colours,
  like,
}: {
  clear: number;
  /** The room the visitor came for; it counts until they have walked there. */
  first?: string | null;
  /** Design of the trends page to begin with, and its colour combination. */
  trend?: string | null;
  colours?: string | null;
  /** Id of a real photo the room is to look like. */
  like?: string | null;
  nav: WalkNav;
  /** Plan of the storey you walk on, without the draft. */
  plan: FloorPlan;
  plans: FloorPlan[];
  /** Plans with the draft applied. */
  shownPlans: FloorPlan[];
  intake?: ProjectIntake | null;
  projectId?: string;
  /** Designs being tried out, one per room; leaving a room keeps its own. */
  drafts: Draft[];
  setDraft: (planId: string, roomId: string, design: RoomDesign | null) => void;
  /** Puts the changed plan into the project. */
  onKeep?: (planId: string, change: (p: FloorPlan) => FloorPlan) => Promise<void>;
  onClose: () => void;
  shot: (scale: number) => string | null | undefined;
}) {
  React.useSyncExternalStore(nav.subscribe, nav.snapshot, nav.snapshot);
  const { user } = useAuth();
  const may = canEdit(user);
  const stands = nav.pose?.room ?? null;
  const [busy, setBusy] = React.useState<{ what: "files" | "ask" | "check" | "compare" | "keep"; part?: number } | null>(null);
  const [queued, setQueued] = React.useState(false);
  // The panel is always about the room you are in: walk into another one and it
  // follows. It waits while you are on the way (not to flash every room passed)
  // and while a request is being worked on.
  // a design of the trends page is shown without a price
  const [fromTrend] = React.useState(!!trend);
  const [roomId, setRoomId] = React.useState(first ?? stands);
  /** A room chosen here counts before you stand in it: until you arrive or go elsewhere. */
  const [chosen, setChosen] = React.useState<{ room: string; from?: string | null } | null>(first ? { room: first } : null);
  if (!busy && !nav.moving) {
    if (chosen) {
      if (stands === chosen.room || (chosen.from !== undefined && stands !== chosen.from)) setChosen(null);
    } else if (stands && stands !== roomId) setRoomId(stands);
  }
  const draft = drafts.find((d) => d.planId === plan.id && d.design.room_id === roomId) ?? null;
  const setDraft = (d: Draft | null) => {
    if (roomId) putDraft(plan.id, roomId, d?.design ?? null);
  };
  const here = plan.rooms.find((r) => r.id === roomId);
  const possible = plan.rooms.filter((r) => canDesign(r.kind) && r.polygon.length >= 3);
  const room = here && canDesign(here.kind) ? here : null;
  const group = groupOf(room?.kind ?? "") ?? "living";
  const saved = room ? designOf(plan, room.id) : undefined;
  const design = draft?.design ?? saved;

  const walkTo = (id: string) => {
    setChosen({ room: id, from: stands });
    setRoomId(id);
    nav.goRoom?.(id);
  };
  /** Other rooms with a design that is not in the plan yet. */
  const waiting = drafts.filter((d) => d !== draft).map((d) => ({ d, room: plans.find((p) => p.id === d.planId)?.rooms.find((r) => r.id === d.design.room_id) }));
  // what this room's design costs, whatever is being tried in the others
  const [without, withIt] = React.useMemo(() => {
    const others = plans.map((p) => drafts.reduce((q, d) => (d.design.room_id !== roomId && d.planId === p.id ? applyDesign(q, d.design, clear).plan : q), p));
    const own = drafts.find((d) => d.design.room_id === roomId);
    return [others, own ? others.map((p) => (p.id === own.planId ? applyDesign(p, own.design, clear).plan : p)) : others];
  }, [plans, drafts, roomId, clear]);

  const status = useQuery({ queryKey: ["designs", "status"], queryFn: api.designs.status, staleTime: 60_000, retry: false });
  const claude = !!status.data?.ready;

  // the versions of this room; the map outlives the panel, the counter redraws
  const key = `${plan.id}|${room?.id ?? ""}`;
  const [, redraw] = React.useReducer((n: number) => n + 1, 0);
  const session = sessions.get(key) ?? { versions: [], at: -1, serial: 0 };
  const put = (s: Session) => {
    sessions.set(key, s);
    redraw();
  };
  const { versions, at } = session;
  const now = draft ? versions[at] : undefined;

  const [attached, setAttached] = React.useState<ReferencePicture[]>([]);
  const [wish, setWish] = React.useState("");
  const [editing, setEditing] = React.useState(false);
  const [looks, setLooks] = React.useState(false);
  /** Answer to a request that changed nothing. */
  const [note, setNote] = React.useState<{ asked: string; text: string; room: string } | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const box = React.useRef<HTMLTextAreaElement>(null);
  const stream = React.useRef<HTMLDivElement>(null);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // pictures kept with the design come back when the panel is opened again
  const keptIds = (saved?.references ?? []).join();
  const keptPictures = useQuery({
    queryKey: ["designs", "references", keptIds],
    queryFn: async () => Promise.all(keptIds.split(",").map(async (id) => picture(await api.files.blob(id), id))),
    enabled: !!keptIds,
    staleTime: Infinity,
    retry: false,
  });

  /** Brings the newest request and its answer into sight. */
  const bottom = () =>
    setTimeout(() => {
      const s = stream.current;
      const last = [...(s?.querySelectorAll<HTMLElement>("[data-answer]") ?? [])].at(-1);
      if (s && last) s.scrollBy({ top: last.getBoundingClientRect().top - s.getBoundingClientRect().top - 8, behavior: "smooth" });
    }, 60);

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length) return;
    setBusy({ what: "files" });
    const got: ReferencePicture[] = [];
    try {
      for (const f of list) {
        const free = MAX - attached.length - got.length;
        if (free <= 0) {
          toast.info(`The first ${MAX} pictures are used`);
          break;
        }
        if (VIDEO.test(f.type)) got.push(...(await videoFrames(f, Math.min(5, free), (part) => setBusy({ what: "files", part }))));
        else got.push(await photo(f, f.name));
      }
    } catch (e) {
      toast.error("Couldn't use that file", { description: e instanceof Error ? e.message : undefined });
    }
    setAttached((p) => [...p, ...got].slice(0, MAX));
    setBusy(null);
    box.current?.focus();
  };

  /** Takes a small picture of the room for the version, once it stands still. */
  const photograph = (id: number, tries = 0) => {
    setTimeout(async () => {
      if (!alive.current) return;
      if ((nav.moving || nav.pose?.room !== room?.id) && tries < 8) return photograph(id, tries + 1);
      if (nav.pose?.room !== room?.id) return; // never a picture of another room
      const url = shot(1);
      const s = sessions.get(key);
      if (!url || !s) return;
      const { url: thumb } = await small(url, 240).catch(() => ({ url: "" }));
      if (thumb) put({ ...s, versions: s.versions.map((v) => (v.id === id ? { ...v, thumb } : v)) });
    }, tries ? 700 : 2600);
  };

  const shown = shownPlans.find((p) => p.id === plan.id) ?? plan;
  /** Turns to what the request changed, unless it is in sight already. */
  const lookAt = (next: RoomDesign, after: FloorPlan) => {
    const o = room && changedPiece(shown, after, room, design, next);
    const pose = nav.pose;
    if (!o || !pose) return;
    const d = { x: o.x - pose.p.x, y: o.y - pose.p.y };
    const L = Math.hypot(d.x, d.y) || 1;
    const ahead = (-Math.sin(pose.yaw) * d.x + Math.cos(pose.yaw) * d.y) / L;
    if (pose.room === room.id && ahead > 0.9 && L > 1.2) return;
    const a = (o.rotation * Math.PI) / 180;
    const free = (p: { x: number; y: number }) => pointInPolygon(p, room.polygon) && !(after.objects ?? []).some((x) => {
        const [c, s, dx, dy] = [Math.cos((x.rotation * Math.PI) / 180), Math.sin((x.rotation * Math.PI) / 180), p.x - x.x, p.y - x.y];
        return (x.elevation ?? 0) < 1.5 && (x.height ?? 1) > 0.2 && Math.abs(dx * c + dy * s) < x.width / 2 + 0.28 && Math.abs(-dx * s + dy * c) < x.depth / 2 + 0.28;
      });
    const turnTo = (p: { x: number; y: number }) => nav.go?.(p, yawOf({ x: o.x - p.x, y: o.y - p.y }));
    for (const far of [2.8, 2.4, 2, 3.2, 1.6])
      for (const side of [0, 25, -25, 50, -50]) {
        const t = a + (side * Math.PI) / 180;
        const p = { x: o.x + Math.sin(t) * far, y: o.y - Math.cos(t) * far };
        if (free(p)) return void setTimeout(() => turnTo(p) || turnTo(pose.p), 400);
      }
    setTimeout(() => turnTo(pose.p), 400);
  };

  /** Shows a new version in the room. */
  const show = (v: Omit<Version, "id" | "design"> & { design: Omit<RoomDesign, "room_id"> }, go: boolean, instead?: number) => {
    if (!room) return;
    // a bathroom or dining room starts with its usual pieces
    const usual = group === "other" && !design && instead === undefined && !v.design.custom?.length ? usualPieces(plan, room) : null;
    const next = tidyDesign({ ...v.design, ...(usual ? { custom: usual } : {}), room_id: room.id });
    if (room.kind !== "kitchen") delete next.kitchen;
    const { left, tight, plan: after } = applyDesign(plan, next, clear);
    const s = sessions.get(key) ?? session;
    const id = instead ?? s.serial + 1;
    const cramped = left.length ? `No free place that keeps doors and walking space clear: ${left.join(", ").toLowerCase()}.` : null;
    const narrow = tight.length ? `Placed, but the room is tight there and a door or the way through may be blocked: ${tight.join(", ").toLowerCase()}.` : null;
    // said once, not again with every change
    const said = s.versions.some((x) => cramped && x.missed.includes(cramped));
    const made = { ...v, id, design: next, missed: [...v.missed, ...(cramped && !said ? [cramped] : []), ...(narrow && !s.versions.some((x) => x.missed.includes(narrow)) ? [narrow] : [])] };
    if (instead === undefined) put({ versions: [...s.versions, made].slice(-30), at: Math.min(s.versions.length, 29), serial: id });
    else put({ ...s, versions: s.versions.map((x) => (x.id === instead ? made : x)) });
    setDraft({ planId: plan.id, design: next });
    setNote(null);
    setLooks(false);
    // look at it from the best corner once it is there
    if (go) setTimeout(() => nav.goRoom?.(room.id), 150);
    else lookAt(next, after);
    photograph(id);
    bottom();
    return { id, design: next };
  };

  // a design chosen on the trends page is put on the room once, as a draft
  const begun = React.useRef(false);
  const begin = React.useEffectEvent(() => {
    if (begun.current) return;
    begun.current = true;
    const chosen = trendOf(trend);
    if (!chosen || chosen.kind === "front" || !room || !may) return;
    const combo = comboOf(colours);
    const t = combo ? paint(chosen, combo) : chosen;
    const { recipe, without, size } = recipeFor(t, plan, room, clear);
    show({ design: recipe, name: combo ? `${t.name}, ${combo.name}` : t.name, pictures: [], changes: [...(combo ? [] : [t.about]), ...(size < 1 ? [`Made ${Math.round((1 - size) * 100)}% smaller so it fits this room.`] : []), ...(combo ? [`Colours: ${combo.name}.`] : [])], missed: without.map((w) => `${w}: this room has no free place for it.`), ideas: EXAMPLES[group].next }, true);
    // once only: after a reload the kept design should be seen
    const url = new URL(window.location.href);
    url.searchParams.delete("trend");
    url.searchParams.delete("colours");
    window.history.replaceState(window.history.state, "", url);
  });
  React.useEffect(() => {
    const t = setTimeout(begin, 0);
    return () => clearTimeout(t);
  }, []);

  // a photo chosen on the trends page waits beside the words, ready to be sent
  const brought = React.useRef(false);
  const bring = React.useEffectEvent(async () => {
    if (brought.current || !like || !room || !may) return;
    brought.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("photo");
    window.history.replaceState(window.history.state, "", url);
    if (!claude) return;
    try {
      const p = await photo(await api.trends.picture(like), "Your photo");
      if (!alive.current) return;
      setAttached((l) => [...l, p].slice(0, MAX));
      setWish((w) => w || "Make this room look like the photo");
    } catch (e) {
      toast.info("The photo can't be attached", { description: errorMessage(e) });
    }
  });
  const known = !!status.data;
  React.useEffect(() => {
    if (!known) return;
    const t = setTimeout(() => void bring(), 0);
    return () => clearTimeout(t);
  }, [known]);

  const start = (l: Look) => show({ design: l.design, name: l.name, pictures: [], changes: [l.design.summary], missed: [], ideas: EXAMPLES[group].next }, true);

  const about = () => {
    const xs = room!.polygon.map((p) => p.x);
    const ys = room!.polygon.map((p) => p.y);
    const lost = design ? applyDesign(plan, design, clear).left : [];
    return `${group === "other" ? room!.name : GROUP_NAME[group]}, ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} m, ${polygonArea(room!.polygon).toFixed(0)} m², ${clear.toFixed(2)} m high.\n${sketchOf(shown, room!)}${lost.length ? `\nWanted before, but found no place: ${lost.join(", ")}.` : ""}`;
  };
  const view = async () => {
    const url = shot(1);
    return url ? (await small(url, 1280)).blob : null;
  };

  /** The finished room from its best corner; null when the visitor went elsewhere. */
  const finished = async () => {
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    await wait(2600);
    if (!alive.current || !room) return null;
    nav.goRoom?.(room.id);
    for (let i = 0; i < 40 && alive.current; i++) {
      await wait(250);
      if (!nav.moving) break;
    }
    await wait(1200);
    return alive.current && nav.pose?.room === room.id ? view() : null;
  };

  const ask = async (text = wish) => {
    const asked = text.trim();
    if (busy?.what === "files") {
      // sent as soon as the pictures are ready
      setQueued(true);
      return;
    }
    if (!room || busy || (!asked && !attached.length)) return;
    if (!may) return;
    const images = attached;
    const name = asked || "From your pictures";
    if (!claude) {
      if (images.length) {
        toast.info("Pictures need the Claude connection", { description: asked ? "Your words are used now; the picture stays attached." : "Say in words what you like in the picture, or start from a look." });
        if (!asked) return;
      }
      const look = firstLook(asked, group);
      const r = readWish(asked, design ?? look.design, group, !design);
      if (design && !r.changes.length) {
        setNote({ asked, room: room.id, text: r.already && !r.missed.length ? "It is already like that." : "I did not understand that one. Name a part and a colour or material, such as “base cabinets in sage green”. Free wording and pictures need the Claude connection." });
        bottom();
        return;
      }
      show({ design: r.design, name, asked, pictures: [], changes: design ? r.changes : [`Started from the look “${look.name}”.`, ...r.changes], missed: r.missed.map((m) => `Not understood: “${m}”.`), ideas: EXAMPLES[group].next.filter((x) => x.toLowerCase() !== asked.toLowerCase()) }, !design);
      setWish("");
      return;
    }
    setBusy({ what: "ask" });
    bottom();
    try {
      if (design && asked) {
        const earlier = versions.slice(0, at + 1).flatMap((v) => (v.asked ? [v.asked.replace(/\s+/g, " ")] : [])).slice(-6).join("\n");
        const r = await api.designs.revise({ wish: asked, earlier, room: about(), design, images: images.map((p) => p.blob), view: await view() });
        if (!r.changes.length) {
          setNote({ asked, room: room.id, text: r.not_covered.join(" ") || "It is already like that." });
          setWish("");
          setAttached([]);
          bottom();
          return;
        }
        show({ design: r.design, name, asked, pictures: images, changes: r.changes, missed: r.not_covered, ideas: r.ideas }, false);
      } else {
        const r = await api.designs.read(images.map((p) => p.blob), about(), asked);
        const v = { design: r.design, name, asked, pictures: images, changes: [r.design.summary], missed: r.not_covered, ideas: r.ideas, read: images.length > 0 };
        const first = show(v, true);
        setWish("");
        setAttached([]);
        if (first && images.length) {
          // a second look at the finished room beside the picture; the first version can be seen meanwhile
          setBusy({ what: "check" });
          const seen = await finished();
          const c = seen && (await api.designs.compare(images.map((p) => p.blob), [seen], first.design, asked).catch(() => null));
          if (c && c.differences.length && alive.current) show({ ...v, design: c.design, changes: [c.design.summary, "Checked against your picture and corrected."], missed: c.not_covered }, false, first.id);
        }
      }
      setWish("");
      setAttached([]);
    } catch (e) {
      toast.error("Couldn't make this concept", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const send = React.useEffectEvent(() => {
    setQueued(false);
    void ask();
  });
  React.useEffect(() => {
    if (!queued || busy) return;
    const t = setTimeout(send, 0);
    return () => clearTimeout(t);
  }, [queued, busy]);

  const compare = async () => {
    if (!design || !now) return;
    const pictures = now.pictures;
    setBusy({ what: "compare" });
    try {
      const v = await view();
      if (!v) return;
      const r = await api.designs.compare(pictures.map((p) => p.blob), [v], design, versions.slice(0, at + 1).flatMap((x) => (x.asked ? [x.asked] : [])).join("\n").slice(-1500));
      if (!r.differences.length) toast.success("It matches your picture");
      else show({ design: r.design, name: "Closer to your picture", pictures, changes: r.differences.map((d) => `Corrected: ${d}`), missed: r.not_covered, ideas: now.ideas, read: true }, false);
    } catch (e) {
      toast.error("Couldn't compare", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const open = (i: number) => {
    const v = versions[i];
    put({ ...session, at: i });
    setDraft(v ? { planId: plan.id, design: v.design } : null);
    if (v && !v.thumb) photograph(v.id);
  };

  /** Pictures that led to the version on screen, at most six. */
  const used = versions.slice(0, at + 1).flatMap((v) => v.pictures).filter((p, i, l) => l.indexOf(p) === i).slice(-MAX);

  const keep = async () => {
    if (!draft || !onKeep) return;
    setBusy({ what: "keep" });
    try {
      let references = draft.design.references;
      if (projectId && used.length) references = (await Promise.all(used.map((p) => api.designs.keepReference(projectId, p.blob, p.name)))).map((r) => r.id);
      else if (saved && !references.length) references = saved.references;
      const next = { ...draft.design, references };
      await change((p) => applyDesign(p, next, clear).plan, "Design kept: the plan, the 3D view and the BOQ now have it");
      setDraft(null);
    } catch (e) {
      toast.error("Couldn't save the design", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  /** Changes the plan and offers the way back. */
  const change = async (recipe: (p: FloorPlan) => FloorPlan, done: string) => {
    const was = { designs: plan.designs ?? [], objects: plan.objects ?? [] };
    await onKeep?.(plan.id, recipe);
    toast.success(done, { duration: 12_000, action: { label: "Undo", onClick: () => void onKeep?.(plan.id, (p) => ({ ...p, ...was }))?.catch((e) => toast.error("Couldn't undo", { description: errorMessage(e) })) } });
  };

  const edit: Change = (patch) => {
    if (!design || !room) return;
    const next = { ...design, ...patch };
    const last = draft ? versions[at] : undefined;
    if (last?.hand && at === versions.length - 1) {
      put({ ...session, versions: versions.map((v) => (v === last ? { ...v, design: next } : v)) });
      photograph(last.id);
    } else {
      const id = session.serial + 1;
      put({ versions: [...versions, { id, design: next, name: "Changed by hand", pictures: [], changes: ["Changed by hand."], missed: [], ideas: [], hand: true }].slice(-30), at: Math.min(versions.length, 29), serial: id });
      photograph(id);
    }
    setDraft({ planId: plan.id, design: next });
  };

  const lookGrid = (
    <div className="grid grid-cols-2 gap-1.5">
      {LOOKS.filter((l) => l.room === group).map((l) => (
        <button key={l.id} type="button" disabled={!may || !!busy} onClick={() => start(l)} title={l.design.summary} className="rounded-lg border p-1.5 text-left transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
          <span className="mb-1 flex h-8 overflow-hidden rounded">
            {lookColours(l.design).map((c, i) => (
              <span key={i} className="flex-1" style={{ background: c }} />
            ))}
          </span>
          {l.name}
        </button>
      ))}
    </div>
  );

  const shownVersions = versions.map((v, i) => ({ v, i }));
  const chat = versions.slice(0, at + 1).slice(-4);

  return (
    <section
      aria-label="Room concept"
      className={cn(
        "absolute bottom-3 right-3 top-28 z-10 flex @4xl:top-3 w-88 max-w-[calc(100%-1.5rem)] flex-col rounded-xl border bg-card/95 text-xs shadow-lg backdrop-blur",
        // on a phone the lower half, so the room stays in sight
        versions.length > 0 && "max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-[42%] max-sm:w-auto max-sm:max-w-none",
      )}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (room && may && !busy) void addFiles(e.dataTransfer.files);
      }}
    >
      <header className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          <Wand2 className="size-4 text-primary" /> {room ? `Concept: ${room.name}` : "Room concepts"}
        </span>
        <button type="button" aria-label="Close concepts" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      {!room ? (
        <div className="space-y-2 p-3">
          <p className="text-muted-foreground">{possible.length ? "Which room shall we design?" : "This floor has no rooms yet. Draw or mark them in 2D first."}</p>
          <div className="flex flex-wrap gap-1.5">
            {possible.map((r) => (
              <Button key={r.id} size="sm" variant="outline" onClick={() => walkTo(r.id)}>
                {r.name}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* versions: the way back */}
          {versions.length > 0 && (
            <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b p-2" role="group" aria-label="Versions">
              <button type="button" aria-pressed={!draft} disabled={!!busy} onClick={() => open(-1)} className={cn("w-18 shrink-0 rounded-md border p-0.5 text-center text-[10px] leading-tight", !draft && "border-primary ring-1 ring-primary")}>
                <span className="flex h-10 items-center justify-center rounded bg-muted text-muted-foreground">{saved ? "Kept" : "Empty"}</span>
                <span className="mt-0.5 block truncate px-0.5">In your plan</span>
              </button>
              {shownVersions.map(({ v, i }) => (
                <button key={v.id} type="button" aria-pressed={!!draft && i === at} disabled={!!busy} onClick={() => open(i)} title={v.name} className={cn("w-18 shrink-0 rounded-md border p-0.5 text-center text-[10px] leading-tight", draft && i === at && "border-primary ring-1 ring-primary")}>
                  {v.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a local picture
                    <img src={v.thumb} alt="" className="h-10 w-full rounded object-cover" />
                  ) : (
                    <span className="flex h-10 items-center justify-center rounded bg-muted">
                      <Loader2 className="size-3 animate-spin text-muted-foreground" />
                    </span>
                  )}
                  <span className="mt-0.5 block truncate px-0.5">
                    {i + 1}. {v.name}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div ref={stream} className="flex-1 space-y-4 overflow-y-auto p-3">
            {!design && (
              <>
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold">What would you like here?</p>
                  <p className="text-muted-foreground">Add a picture you love, or describe it below. It is built in your own room, at its real size, and the BOQ follows.</p>
                </div>
                <button
                  type="button"
                  disabled={!!busy || !may}
                  onClick={() => input.current?.click()}
                  className="flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed px-3 py-5 text-muted-foreground transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60"
                >
                  <ImagePlus className="size-5" />
                  <span className="font-medium text-foreground">Add photos or a video</span>
                  Drop them here, or click to choose
                </button>
                <div className="flex flex-wrap gap-1.5">
                  {EXAMPLES[group].first.map((t) => (
                    <button key={t} type="button" disabled={!!busy || !may} onClick={() => void ask(t)} className="rounded-full border px-2.5 py-1 text-left text-[11px] transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
                      {t}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <p className="font-medium">Or start from a look</p>
                  {lookGrid}
                </div>
              </>
            )}

            {draft && chat.map((v, i) => <Bubble key={v.id} v={v} last={i === chat.length - 1} busy={!!busy} onIdea={(t) => void ask(t)} onCompare={claude && v.read ? () => void compare() : undefined} />)}

            {!draft && saved && (
              <div className="space-y-2">
                <p className="font-medium">In your plan now</p>
                {saved.summary && <p className="text-muted-foreground">{saved.summary}</p>}
                {keptPictures.data && (
                  <div className="flex flex-wrap gap-1">
                    {keptPictures.data.map((p) => (
                      // eslint-disable-next-line @next/next/no-img-element -- a local object URL
                      <img key={p.id} src={p.url} alt="Reference" className="h-14 rounded-md object-cover" />
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {EXAMPLES[group].next.map((t) => (
                    <button key={t} type="button" disabled={!!busy || !may} onClick={() => void ask(t)} className="rounded-full border px-2.5 py-1 text-left text-[11px] transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {note && note.room === room.id && (
              <div className="space-y-2" role="status" data-answer>
                <p className="ml-8 rounded-xl rounded-br-sm bg-primary-soft px-3 py-2 text-primary-soft-foreground">{note.asked}</p>
                <p className="flex gap-1.5 text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" /> {note.text}
                </p>
              </div>
            )}

            {(busy?.what === "ask" || busy?.what === "check" || busy?.what === "compare") && (
              <p className="flex items-center gap-1.5 text-muted-foreground" role="status" data-answer>
                <Loader2 className="size-3.5 animate-spin" /> {busy.what === "check" ? "Your first version is there. Comparing it with your picture…" : busy.what === "compare" ? "Comparing your room with your picture…" : attached.length ? "Looking at your picture and planning the room… This can take a minute." : "Working on it… New pieces are drawn part by part, which can take a minute or two."}
              </p>
            )}

            {design && (
              <div className="space-y-3 border-t pt-3">
                <button type="button" aria-expanded={looks} onClick={() => setLooks((v) => !v)} className="flex w-full items-center gap-1.5 font-medium hover:text-primary">
                  <Sparkles className="size-3.5" /> Try another look <ChevronDown className={cn("ml-auto size-3.5 transition", looks && "rotate-180")} />
                </button>
                {looks && lookGrid}
                <button type="button" aria-expanded={editing} onClick={() => setEditing((v) => !v)} className="flex w-full items-center gap-1.5 font-medium hover:text-primary">
                  <SlidersHorizontal className="size-3.5" /> Choose materials and colours yourself <ChevronDown className={cn("ml-auto size-3.5 transition", editing && "rotate-180")} />
                </button>
                {editing && (
                  <fieldset className="min-w-0" disabled={!may || !!busy}>
                    <DesignList design={design} group={group} change={edit} />
                  </fieldset>
                )}
              </div>
            )}
          </div>

          {/* the request */}
          <div className="space-y-1.5 border-t p-2">
            {attached.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {attached.map((p) => (
                  <span key={p.id} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
                    <img src={p.url} alt={p.name} className="h-12 rounded-md border object-cover" />
                    <button type="button" aria-label="Remove picture" onClick={() => setAttached((l) => l.filter((x) => x !== p))} className="absolute -right-1 -top-1 rounded-full bg-foreground p-0.5 text-background">
                      <X className="size-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form
              className="flex items-end gap-1 rounded-lg border bg-card p-1 focus-within:ring-2 focus-within:ring-ring"
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <Button type="button" size="icon-sm" variant="ghost" aria-label="Add photos or a video" title="Add photos or a video" disabled={!!busy || !may || attached.length >= MAX} onClick={() => input.current?.click()}>
                {busy?.what === "files" ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              </Button>
              <textarea
                ref={box}
                rows={2}
                value={wish}
                maxLength={1500}
                disabled={!may}
                aria-label="What would you like?"
                placeholder={busy?.what === "files" && busy.part ? `Picking the clearest frames… ${Math.round(busy.part * 100)}%` : design ? "What shall we change? For example: open oak shelves" : "Describe the room you have in mind"}
                onChange={(e) => setWish(e.currentTarget.value)}
                onKeyDown={(e) => {
                  e.stopPropagation(); // typing must not walk
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask();
                  }
                }}
                onPaste={(e) => {
                  const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
                  if (!files.length) return;
                  e.preventDefault();
                  void addFiles(files);
                }}
                className="field-sizing-content max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1 py-1 text-xs outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" size="icon-sm" aria-label="Show it in my room" title="Show it in my room" disabled={(!!busy && busy.what !== "files") || !may || queued || (!wish.trim() && !attached.length)}>
                {busy?.what === "ask" || queued ? <Loader2 className="animate-spin" /> : <ArrowUp />}
              </Button>
            </form>
            {status.data && (
              <p className="px-1 text-[11px] leading-snug text-muted-foreground">
                {claude ? "Your words, pictures and a picture of the room go to Claude (Anthropic); each request is charged to your Claude account." : "Simple requests work now, free of charge. Reading pictures needs a Claude API key."}
              </p>
            )}
            <input
              ref={input}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/*"
              className="hidden"
              aria-label="Reference photos or video"
              onChange={(e) => {
                const files = [...(e.currentTarget.files ?? [])];
                e.currentTarget.value = "";
                void addFiles(files);
              }}
            />
          </div>
        </>
      )}

      {room && (draft || saved) && (
        <footer className="space-y-2 border-t p-3">
          {draft && !fromTrend && <CostChange plans={withIt} before={without} intake={intake} />}
          <div className="flex gap-1.5">
            {draft ? (
              <>
                <Button size="sm" className="flex-1" disabled={!may || !onKeep || !!busy} onClick={() => void keep()}>
                  {busy?.what === "keep" ? <Loader2 className="animate-spin" /> : <Check />} Keep this design
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => open(-1)} title="Shows your plan again; the versions stay here">
                  Not now
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" disabled={!may || !onKeep || !!busy} onClick={() => void change((p) => removeDesign(p, room.id), "Design removed").catch((e) => toast.error("Couldn't remove it", { description: errorMessage(e) }))}>
                <Trash2 /> Remove this design
              </Button>
            )}
          </div>
        </footer>
      )}
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t px-3 py-2">
          <span className="text-muted-foreground">Not kept yet:</span>
          {waiting.map(({ d, room: r }) => (
            <button key={d.planId + d.design.room_id} type="button" disabled={!!busy || d.planId !== plan.id} onClick={() => walkTo(d.design.room_id)} title={d.planId === plan.id ? "Go there to keep it" : "On another floor"} className="rounded-full border px-2 py-0.5 text-[11px] transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
              {r?.name ?? "Room"}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
