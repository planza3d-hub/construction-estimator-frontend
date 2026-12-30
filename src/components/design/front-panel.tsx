"use client";
// The front elevation panel: show a picture of a house front or say what you
// would like, see it on this very house, ask for changes, go back to any
// version, then keep one. Claude reads pictures and free wording, and looks
// once more at what was built before you see it as finished.
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Building2, Check, ChevronDown, ImagePlus, Info, Loader2, Moon, Ruler, SlidersHorizontal, Sparkles, Sun, Sunset, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { FloorPlan, FrontDesign, FrontElement, FrontSide, ProjectIntake } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { Heights } from "@/components/plan3d/model";
import { applyFront, frontOf } from "@/lib/design/front-apply";
import { fitFront, madeFor } from "@/lib/design/front-fit";
import { FRONT_LOOKS } from "@/lib/design/front-looks";
import { describeFront, guessSide, measureFront } from "@/lib/design/front-sheet";
import { firstFrontLook, readFrontWish, sayFront } from "@/lib/design/front-wish";
import { FRONT_CHOICES, FRONT_KINDS, FRONT_MATERIALS } from "@/lib/design/front-words";
import { VIDEO, photo, picture, small, videoFrames, type ReferencePicture } from "@/lib/design/reference-pictures";
import { storeys } from "@/lib/design/storeys";
import { Button } from "@/components/ui/button";
import { CostChange } from "./design-cost";
import { Choice, Colour, Row } from "./design-list";
import { Bubble } from "./design-panel";
import { FrontDrawing, FrontSvg } from "./front-drawing";

const MAX = 6;

interface Version {
  id: number;
  design: FrontDesign;
  name: string;
  asked?: string;
  pictures: ReferencePicture[];
  changes: string[];
  missed: string[];
  ideas: string[];
  thumb?: string;
  hand?: boolean;
  /** Claude made it from pictures, so it can be compared with them. */
  read?: boolean;
}
interface Session {
  versions: Version[];
  at: number;
  serial: number;
}
/** What was tried for each house, kept while the page is open. */
const sessions = new Map<string, Session>();

const FIRST = ["Modern white front with a stone tower and wooden louvres", "Kerala style with a sloping tiled roof", "Rajasthani front with jaali and arches", "Simple and low cost, but fresh"];
const NEXT = ["Darker stone", "Add wooden louvres on the left", "Glass railing", "Add wall lights", "Brick compound wall"];
const SIDES: Record<FrontSide, string> = { bottom: "Bottom of the plan", right: "Right side of the plan", top: "Top of the plan", left: "Left side of the plan" };

export function FrontPanel({
  priced = true,
  plans,
  intake,
  heights,
  title,
  projectId,
  draft,
  setDraft,
  onKeep,
  onClose,
  face,
  hour,
  setHour,
  shot,
  startLook,
}: {
  /** Show what the change costs. Not for a front chosen on the trends page. */
  priced?: boolean;
  /** The project's plans, without the draft. */
  plans: FloorPlan[];
  intake?: ProjectIntake | null;
  heights: Heights;
  title: string;
  projectId?: string;
  draft: FrontDesign | null;
  setDraft: (d: FrontDesign | null) => void;
  onKeep?: (planId: string, change: (p: FloorPlan) => FloorPlan) => Promise<void>;
  onClose: () => void;
  /** Turns the camera straight to the front. */
  face: () => void;
  hour: number;
  setHour: (h: number) => void;
  shot: (scale: number) => string | null | undefined;
  /** A look to put on as soon as the panel opens. */
  startLook?: string | null;
}) {
  const { user } = useAuth();
  const may = canEdit(user);
  const saved = frontOf(plans);
  const design = draft ?? saved;
  const [side, setSide] = React.useState<FrontSide>(() => saved?.side ?? guessSide(plans[0]));
  const [busy, setBusy] = React.useState<{ what: "files" | "ask" | "check" | "compare" | "keep"; part?: number } | null>(null);
  const [drawing, setDrawing] = React.useState(false);

  const bare = React.useMemo(() => applyFront(plans, null), [plans]);
  const sheet = React.useMemo(() => measureFront(storeys(bare, intake), heights, side), [bare, intake, heights, side]);
  const withIt = React.useMemo(() => (design ? applyFront(plans, design) : plans), [plans, design]);
  const fitted = React.useMemo(() => (design ? fitFront(design, storeys(withIt, intake), heights) : null), [design, withIt, intake, heights]);

  const status = useQuery({ queryKey: ["designs", "status"], queryFn: api.designs.status, staleTime: 60_000, retry: false });
  const claude = !!status.data?.ready;

  const key = `${projectId ?? ""}|${plans[0]?.id ?? ""}`;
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
  const [waiting, setWaiting] = React.useState(false);
  const [looks, setLooks] = React.useState(false);
  const [note, setNote] = React.useState<{ asked: string; text: string } | null>(null);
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

  const keptIds = (saved?.references ?? []).join();
  const keptPictures = useQuery({
    queryKey: ["designs", "references", keptIds],
    queryFn: async () => Promise.all(keptIds.split(",").map(async (id) => picture(await api.files.blob(id), id))),
    enabled: !!keptIds,
    staleTime: Infinity,
    retry: false,
  });

  /** Small drawings of every look on this house. */
  const samples = React.useMemo(() => {
    if (!sheet) return [];
    const list = storeys(bare, intake);
    return FRONT_LOOKS.map((look) => ({ look, front: fitFront(look.make(sheet), list, heights) }));
  }, [sheet, bare, intake, heights]);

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

  /** A straight-on picture once the camera and the new parts are in place. */
  const look = async (wait: number, daylight = false) => {
    face();
    const was = hour;
    if (daylight && (hour < 8 || hour > 16)) setHour(11);
    await new Promise((ok) => setTimeout(ok, wait));
    const url = alive.current ? shot(1) : null;
    if (daylight && was !== hour) setHour(was);
    return url ? (await small(url, 1400)).blob : null;
  };
  const photograph = (id: number) => {
    setTimeout(async () => {
      const url = alive.current ? shot(1) : null;
      if (!url) return;
      const { url: thumb } = await small(url, 240).catch(() => ({ url: "" }));
      const s = sessions.get(key);
      if (thumb && s) put({ ...s, versions: s.versions.map((v) => (v.id === id ? { ...v, thumb } : v)) });
    }, 2200);
  };

  const show = (v: Omit<Version, "id">, replace = false) => {
    if (!sheet) return;
    const s = sessions.get(key) ?? session;
    const id = replace ? s.versions[s.at].id : s.serial + 1;
    const next = { ...v, id, design: { ...v.design, side, made_for: v.design.made_for?.x?.length ? v.design.made_for : madeFor(sheet) } };
    const list = replace ? s.versions.map((x) => (x.id === id ? next : x)) : [...s.versions, next].slice(-30);
    put({ versions: list, at: replace ? s.at : list.length - 1, serial: Math.max(s.serial, id) });
    setDraft(next.design);
    setNote(null);
    setLooks(false);
    if (!design) face();
    photograph(id);
    bottom();
    return next;
  };

  const start = (id: string) => {
    const l = FRONT_LOOKS.find((x) => x.id === id);
    if (!l || !sheet) return;
    const d = l.make(sheet);
    show({ design: d, name: l.name, pictures: [], changes: [d.summary], missed: [], ideas: NEXT });
  };

  const begun = React.useRef(false);
  const begin = React.useEffectEvent(() => {
    if (begun.current) return;
    begun.current = true;
    if (!startLook || !may || draft) return;
    start(startLook);
    // once only: after a reload the kept front should be seen
    const url = new URL(window.location.href);
    if (url.searchParams.has("front")) {
      url.searchParams.set("front", "1");
      window.history.replaceState(window.history.state, "", url);
    }
  });
  React.useEffect(() => {
    const t = setTimeout(begin, 0);
    return () => clearTimeout(t);
  }, []);

  const ask = async (text = wish) => {
    const asked = text.trim();
    if (busy?.what === "files") {
      // sent as soon as the pictures are ready
      setWaiting(true);
      return;
    }
    if (!sheet || busy || !may || (!asked && !attached.length)) return;
    const images = attached;
    const name = asked || "From your picture";
    if (!claude) {
      if (images.length) {
        toast.info("Pictures need the Claude connection", { description: asked ? "Your words are used now; the picture stays attached." : "Say in words what you like in the picture, or start from a look." });
        if (!asked) return;
      }
      const l = firstFrontLook(asked);
      if (!design) {
        const d = l.make(sheet);
        show({ design: d, name, asked, pictures: [], changes: [`Started from the look “${l.name}”.`, d.summary], missed: [], ideas: NEXT });
      } else {
        const r = readFrontWish(asked, design, sheet);
        if (!r.changes.length) {
          setNote({ asked, text: r.missed[0]?.startsWith("The front already") ? `${r.missed[0]}.` : "I did not understand that one. Name a part and a colour or material, such as “darker stone” or “add wooden louvres on the left”. Free wording and pictures need the Claude connection." });
          bottom();
          return;
        }
        show({ design: r.design, name, asked, pictures: [], changes: r.changes, missed: r.missed.map((m) => `Not understood: “${m}”.`), ideas: NEXT.filter((x) => x.toLowerCase() !== asked.toLowerCase()) });
      }
      setWish("");
      return;
    }
    setBusy({ what: "ask" });
    bottom();
    try {
      const house = describeFront(sheet);
      if (design && asked) {
        const earlier = versions.slice(0, at + 1).flatMap((v) => (v.asked ? [v.asked.replace(/\s+/g, " ")] : [])).slice(-6).join("\n");
        const r = await api.designs.front.revise({ wish: asked, earlier, house, design: fitted?.design ?? design, images: images.map((p) => p.blob), view: await look(900, true) });
        if (!r.changes.length) {
          setNote({ asked, text: r.not_covered.join(" ") || "It is already like that." });
          bottom();
        } else show({ design: r.design, name, asked, pictures: images, changes: r.changes, missed: r.not_covered, ideas: r.ideas });
      } else {
        const r = await api.designs.front.read({ images: images.map((p) => p.blob), view: await look(900, true), house, wish: asked });
        const first = show({ design: r.design, name, asked, pictures: images, changes: [r.design.summary], missed: r.not_covered, ideas: r.ideas, read: images.length > 0 });
        setWish("");
        setAttached([]);
        // a second look at what was really built, like an architect stepping back
        if (first) {
          setBusy({ what: "check" });
          const v = await look(3200, true);
          if (v && alive.current) {
            const c = await api.designs.front.compare({ images: images.map((p) => p.blob), views: [v], house, design: first.design, wish: asked || (images.length ? "" : first.design.summary) }).catch(() => null);
            if (c?.differences.length && alive.current) show({ ...first, design: { ...c.design, made_for: first.design.made_for }, changes: [c.design.summary, "Checked against " + (images.length ? "your picture" : "your words") + " and corrected."], missed: c.not_covered, ideas: c.ideas.length ? c.ideas : first.ideas }, true);
          }
        }
      }
      setWish("");
      setAttached([]);
    } catch (e) {
      toast.error("Couldn't make this front", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const send = React.useEffectEvent(() => {
    setWaiting(false);
    void ask();
  });
  React.useEffect(() => {
    if (!waiting || busy) return;
    const t = setTimeout(send, 0);
    return () => clearTimeout(t);
  }, [waiting, busy]);

  const used = versions.slice(0, at + 1).flatMap((v) => v.pictures).filter((p, i, l) => l.indexOf(p) === i).slice(-MAX);

  const compare = async () => {
    if (!design || !now || !sheet) return;
    const pictures = now.pictures.length ? now.pictures : used;
    setBusy({ what: "compare" });
    try {
      const v = await look(1200, true);
      if (!v) return;
      const r = await api.designs.front.compare({ images: pictures.map((p) => p.blob), views: [v], house: describeFront(sheet), design: fitted?.design ?? design, wish: now.asked ?? "" });
      if (!r.differences.length) toast.success("It matches your picture");
      else show({ design: r.design, name: "Closer to your picture", pictures, changes: r.differences.map((d) => `Corrected: ${d}`), missed: r.not_covered, ideas: now.ideas, read: true });
    } catch (e) {
      toast.error("Couldn't compare", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const open = (i: number) => {
    const v = versions[i];
    put({ ...session, at: i });
    setDraft(v?.design ?? null);
    if (v && !v.thumb) photograph(v.id);
  };

  /** Writes the plans that differ, the lowest one last so that the design comes with its windows. */
  const write = async (next: FloorPlan[], done: string) => {
    const was = plans;
    const save = async (to: FloorPlan[], from: FloorPlan[]) => {
      for (let i = to.length - 1; i >= 0; i--) {
        if (to[i] === from[i]) continue;
        const { front, openings } = to[i];
        await onKeep?.(to[i].id, (p) => {
          const q: FloorPlan = { ...p, openings: p.openings.map((o) => ({ ...o, ...pickSize(openings.find((x) => x.id === o.id)) })) };
          if (i === 0) {
            if (front) q.front = front;
            else delete q.front;
          }
          return q;
        });
      }
    };
    await save(next, was);
    toast.success(done, { duration: 12_000, action: { label: "Undo", onClick: () => void save(was, next).catch((e) => toast.error("Couldn't undo", { description: errorMessage(e) })) } });
  };

  const keep = async () => {
    if (!draft || !fitted || !onKeep) return;
    setBusy({ what: "keep" });
    try {
      let references = draft.references;
      if (projectId && used.length) references = (await Promise.all(used.map((p) => api.designs.keepReference(projectId, p.blob, p.name)))).map((r) => r.id);
      else if (saved && !references.length) references = saved.references;
      await write(applyFront(plans, { ...fitted.design, references, measured: fitted.measured }), "Front kept: the plan, the 3D view and the BOQ now have it");
      setDraft(null);
    } catch (e) {
      toast.error("Couldn't save the front", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const edit = (patch: Partial<FrontDesign>) => {
    if (!design) return;
    const changed = { ...design, ...patch };
    const next = { ...changed, summary: sayFront(changed) };
    const last = draft ? versions[at] : undefined;
    if (last?.hand && at === versions.length - 1) {
      put({ ...session, versions: versions.map((v) => (v === last ? { ...v, design: next } : v)) });
      photograph(last.id);
    } else {
      const id = session.serial + 1;
      const list = [...versions, { id, design: next, name: "Changed by hand", pictures: [], changes: ["Changed by hand."], missed: [], ideas: [], hand: true }].slice(-30);
      put({ versions: list, at: list.length - 1, serial: id });
      photograph(id);
    }
    setDraft(next);
  };

  const grid = (
    <div className="grid grid-cols-2 gap-1.5">
      {samples.map(({ look: l, front }) => (
        <button key={l.id} type="button" disabled={!may || !!busy} onClick={() => start(l.id)} title={l.about} className="overflow-hidden rounded-lg border text-left transition hover:border-primary/50 hover:shadow-md disabled:opacity-60">
          <span className="flex h-20 items-end justify-center bg-gradient-to-b from-sky-100 to-sky-50 dark:from-slate-700 dark:to-slate-800">{front && <FrontSvg front={front} plain className="h-full w-full" />}</span>
          <span className="block px-2 pt-1.5 font-medium">{l.name}</span>
          <span className="block px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">{l.about}</span>
        </button>
      ))}
    </div>
  );

  const chat = versions.slice(0, at + 1).slice(-4);
  const chip = "rounded-full border px-2.5 py-1 text-left text-[11px] transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60";
  const working = busy && { ask: attached.length ? "Studying your picture and laying it out on your house… This can take a minute or two." : "Designing the front… This can take a minute or two.", check: "Your first version is there. Comparing it with what you asked for…", compare: "Comparing your front with your picture…", files: null, keep: null }[busy.what];

  return (
    <section
      aria-label="Front elevation"
      className={cn("absolute bottom-3 right-3 top-28 z-10 flex w-88 max-w-[calc(100%-1.5rem)] flex-col rounded-xl border bg-card/95 text-xs shadow-lg backdrop-blur @4xl:top-3", "max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-[46%] max-sm:w-auto max-sm:max-w-none")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (may && !busy) void addFiles(e.dataTransfer.files);
      }}
    >
      <header className="flex items-center gap-1 border-b px-3 py-2">
        <span className="mr-auto flex items-center gap-1.5 text-[13px] font-semibold">
          <Building2 className="size-4 text-primary" /> Front elevation
        </span>
        {([[Sun, 11, "Day"], [Sunset, 18, "Evening"], [Moon, 19.5, "Night"]] as const).map(([Icon, h, label]) => (
          <button key={h} type="button" aria-label={label} title={label} aria-pressed={hour === h} onClick={() => setHour(h)} className={cn("rounded p-1 transition hover:bg-accent", hour === h ? "bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground")}>
            <Icon className="size-4" />
          </button>
        ))}
        <button type="button" aria-label="Close front elevation" onClick={onClose} className="ml-1 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      {!sheet ? (
        <p className="p-3 text-muted-foreground">The plan has no walls yet. Draw the house in 2D first; its front follows from there.</p>
      ) : (
        <>
          {versions.length > 0 && (
            <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b p-2" role="group" aria-label="Versions">
              <button type="button" aria-pressed={!draft} disabled={!!busy} onClick={() => open(-1)} className={cn("w-18 shrink-0 rounded-md border p-0.5 text-center text-[10px] leading-tight", !draft && "border-primary ring-1 ring-primary")}>
                <span className="flex h-10 items-center justify-center rounded bg-muted text-muted-foreground">{saved ? "Kept" : "Plain"}</span>
                <span className="mt-0.5 block truncate px-0.5">In your plan</span>
              </button>
              {versions.map((v, i) => (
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
                  <p className="text-[13px] font-semibold">How should your house look from the street?</p>
                  <p className="text-muted-foreground">Add a picture of a front you love, or describe it. It is laid out on your own walls, windows and balconies, and the BOQ follows.</p>
                </div>
                <button type="button" disabled={!!busy || !may} onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed px-3 py-4 text-muted-foreground transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
                  <ImagePlus className="size-5" />
                  <span className="font-medium text-foreground">Add a photo of a house front</span>
                  Drop it here, or click to choose
                </button>
                <div className="flex flex-wrap gap-1.5">
                  {FIRST.map((t) => (
                    <button key={t} type="button" disabled={!!busy || !may} onClick={() => void ask(t)} className={chip}>
                      {t}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <p className="font-medium">Or start from a look, shown on your house</p>
                  {grid}
                </div>
              </>
            )}

            {draft && chat.map((v, i) => <Bubble key={v.id} v={v} last={i === chat.length - 1} busy={!!busy} onIdea={(t) => void ask(t)} onCompare={claude && used.length > 0 && v.pictures.length > 0 ? () => void compare() : undefined} />)}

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
                  {NEXT.map((t) => (
                    <button key={t} type="button" disabled={!!busy || !may} onClick={() => void ask(t)} className={chip}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {note && (
              <div className="space-y-2" role="status" data-answer>
                <p className="ml-8 rounded-xl rounded-br-sm bg-primary-soft px-3 py-2 text-primary-soft-foreground">{note.asked}</p>
                <p className="flex gap-1.5 text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" /> {note.text}
                </p>
              </div>
            )}

            {working && (
              <p className="flex items-start gap-1.5 text-muted-foreground" role="status" data-answer>
                <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" /> {working}
              </p>
            )}

            {design && (
              <div className="space-y-3 border-t pt-3">
                {fitted && (
                  <button type="button" onClick={() => setDrawing(true)} className="flex w-full items-center gap-1.5 font-medium hover:text-primary">
                    <Ruler className="size-3.5" /> Elevation drawing with measures
                  </button>
                )}
                <button type="button" aria-expanded={looks} onClick={() => setLooks((v) => !v)} className="flex w-full items-center gap-1.5 font-medium hover:text-primary">
                  <Sparkles className="size-3.5" /> Try another look <ChevronDown className={cn("ml-auto size-3.5 transition", looks && "rotate-180")} />
                </button>
                {looks && grid}
                <button type="button" aria-expanded={editing} onClick={() => setEditing((v) => !v)} className="flex w-full items-center gap-1.5 font-medium hover:text-primary">
                  <SlidersHorizontal className="size-3.5" /> Choose materials and colours yourself <ChevronDown className={cn("ml-auto size-3.5 transition", editing && "rotate-180")} />
                </button>
                {editing && (
                  <fieldset className="min-w-0" disabled={!may || !!busy}>
                    <FrontList design={design} change={edit} />
                  </fieldset>
                )}
              </div>
            )}

            {!draft && !saved && (
              <label className="flex items-center gap-2 border-t pt-3 text-muted-foreground">
                The street is at the
                <select value={side} onChange={(e) => (setSide(e.currentTarget.value as FrontSide), setTimeout(face, 50))} disabled={!may || !!busy} className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-foreground">
                  {Object.entries(SIDES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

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
                placeholder={busy?.what === "files" && busy.part ? `Picking the clearest frames… ${Math.round(busy.part * 100)}%` : design ? "What shall we change? For example: darker stone" : attached.length ? "Anything to change from the picture? (optional)" : "Describe the front you have in mind"}
                onChange={(e) => setWish(e.currentTarget.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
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
              <Button type="submit" size="icon-sm" aria-label="Show it on my house" title="Show it on my house" disabled={(!!busy && busy.what !== "files") || !may || waiting || (!wish.trim() && !attached.length)}>
                {busy?.what === "ask" || waiting ? <Loader2 className="animate-spin" /> : <ArrowUp />}
              </Button>
            </form>
            {status.data && (
              <p className="px-1 text-[11px] leading-snug text-muted-foreground">{claude ? "Your words, pictures and a picture of the house go to Claude (Anthropic); each request is charged to your Claude account." : "Simple requests work now, free of charge. Reading pictures needs a Claude API key."}</p>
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

      {sheet && (draft || saved) && (
        <footer className="space-y-2 border-t p-3">
          {draft && fitted && priced && <Cost plans={plans} design={{ ...fitted.design, measured: fitted.measured }} intake={intake} />}
          {draft && priced && fitted?.usualWall && <p className="text-[11px] text-muted-foreground">The compound wall and gate are not in the cost: your plan has none yet. Add them from the design library.</p>}
          <div className="flex gap-1.5">
            {draft ? (
              <>
                <Button size="sm" className="flex-1" disabled={!may || !onKeep || !!busy} onClick={() => void keep()}>
                  {busy?.what === "keep" ? <Loader2 className="animate-spin" /> : <Check />} Keep this front
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => open(-1)} title="Shows your plan again; the versions stay here">
                  Not now
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" disabled={!may || !onKeep || !!busy} onClick={() => void write(applyFront(plans, null), "Front removed").catch((e) => toast.error("Couldn't remove it", { description: errorMessage(e) }))}>
                <Trash2 /> Remove this front
              </Button>
            )}
          </div>
        </footer>
      )}
      {fitted && drawing && <FrontDrawing front={fitted} title={title} open={drawing} onOpenChange={setDrawing} />}
    </section>
  );
}

/** The colour a material usually has; paint keeps the one it had. */
const NATURAL: Record<string, string> = { concrete: "#c4c0b9", stone: "#a3937c", granite: "#5b5a58", travertine: "#d6c4a8", marble_white: "#ece9e4", brick: "#a65a40", teak: "#96622f", walnut: "#7b5438", oak: "#b98d5f", metal: "#2f3134", glass: "#9fb4ba", roof_tile: "#a8583a", leaf: "#5f7f45" };
const as = (material: string, color: string) => ({ material, color: NATURAL[material] ?? color });

const pickSize = (o?: FloorPlan["openings"][number]) => (o ? { width: o.width, height: o.height, sill: o.sill, position: o.position } : {});

/** The BOQ with this front against the BOQ without any. */
function Cost({ plans, design, intake }: { plans: FloorPlan[]; design: FrontDesign; intake?: ProjectIntake | null }) {
  const key = JSON.stringify(design);
  const [before, after] = React.useMemo(() => [applyFront(plans, null), applyFront(plans, JSON.parse(key) as FrontDesign)], [plans, key]);
  return <CostChange plans={after} before={before} intake={intake} />;
}

/** The front as a list of choices, for changing it by hand. */
function FrontList({ design, change }: { design: FrontDesign; change: (patch: Partial<FrontDesign>) => void }) {
  const finish = (key: "wall" | "plinth" | "compound", title: string) => (
    <Row title={title}>
      <Choice label={title} value={design[key].material} options={FRONT_MATERIALS} onChange={(material) => change({ [key]: { ...design[key], ...as(material, design[key].color) } })} />
      <Colour label={`${title} colour`} value={design[key].color} onChange={(color) => change({ [key]: { ...design[key], color } })} />
    </Row>
  );
  const set = (i: number, patch: Partial<FrontElement> | null) => change({ elements: patch ? design.elements.map((e, k) => (k === i ? { ...e, ...patch } : e)) : design.elements.filter((_, k) => k !== i) });
  const w = design.windows;
  return (
    <div className="space-y-3">
      {finish("wall", "Walls")}
      <Row title="Ground floor">
        <Choice label="Ground floor" value={design.ground?.material ?? "same"} options={{ same: "Like the walls", ...FRONT_MATERIALS }} onChange={(v) => change({ ground: v === "same" ? null : as(v, design.ground?.color ?? "#b8a385") })} />
        {design.ground && <Colour label="Ground floor colour" value={design.ground.color} onChange={(color) => change({ ground: { ...design.ground!, color } })} />}
      </Row>
      {finish("plinth", "Base")}
      <Row title="Windows">
        <Choice label="Window trim" value={w.surround} options={FRONT_CHOICES.surround} onChange={(surround) => change({ windows: { ...w, surround } })} />
        <Colour label="Frame colour" value={w.frame} onChange={(frame) => change({ windows: { ...w, frame } })} />
        <Choice label="Sunshades" value={w.shade} options={FRONT_CHOICES.shade} onChange={(shade) => change({ windows: { ...w, shade } })} />
        <Choice label="Grilles" value={w.bars} options={FRONT_CHOICES.bars} onChange={(bars) => change({ windows: { ...w, bars } })} />
      </Row>
      {(["railing", "parapet"] as const).map((k) => (
        <Row key={k} title={k === "railing" ? "Balcony railings" : "Parapet"}>
          <Choice label={k} value={design[k].style} options={FRONT_CHOICES[k]} onChange={(style) => change({ [k]: { ...design[k], style } })} />
          <Colour label={`${k} colour`} value={design[k].color} onChange={(color) => change({ [k]: { ...design[k], color } })} />
        </Row>
      ))}
      {(["door", "gate"] as const).map((k) => (
        <Row key={k} title={k === "door" ? "Main door" : "Gate"}>
          <Choice label={`${k} style`} value={design[k].style} options={FRONT_CHOICES[k]} onChange={(style) => change({ [k]: { ...design[k], style } })} />
          <Choice label={`${k} material`} value={design[k].material} options={FRONT_MATERIALS} onChange={(material) => change({ [k]: { ...design[k], ...as(material, design[k].color) } })} />
          <Colour label={`${k} colour`} value={design[k].color} onChange={(color) => change({ [k]: { ...design[k], color } })} />
        </Row>
      ))}
      {finish("compound", "Compound wall")}
      {design.elements.map((e, i) => (
        <Row key={`${i}-${e.name}`} title={`${e.name} · ${FRONT_KINDS[e.kind as keyof typeof FRONT_KINDS] ?? e.kind}`}>
          <Choice label={`${e.name} material`} value={e.material} options={FRONT_MATERIALS} onChange={(material) => set(i, as(material, e.color))} />
          <Colour label={`${e.name} colour`} value={e.color} onChange={(color) => set(i, { color })} />
          <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${e.name}`} onClick={() => set(i, null)}>
            <Trash2 />
          </Button>
        </Row>
      ))}
    </div>
  );
}
