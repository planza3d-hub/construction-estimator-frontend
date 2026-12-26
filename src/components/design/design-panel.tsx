"use client";
// "Design this room": upload photos or a video of an interior (or take a
// ready-made look), see it in the real room at once, correct it, check what
// it does to the BOQ, then keep it.
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, GitCompareArrows, ImagePlus, Loader2, Plus, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import type { DesignItem, FloorPlan, ProjectIntake, RoomDesign } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { polygonArea } from "@/lib/geometry";
import { DESIGN_ITEMS, GROUP_NAME, type RoomGroup, groupOf, FLOOR_MATERIALS, FURNITURE_MATERIALS, LOOKS, WALL_MATERIALS, applyDesign, canDesign, designOf, removeDesign, tidyDesign } from "@/lib/design/room-design";
import { VIDEO, photo, picture, videoFrames, type ReferencePicture } from "@/lib/design/reference-pictures";
import { Button } from "@/components/ui/button";
import type { WalkNav } from "./walk-nav";

export interface Draft {
  planId: string;
  design: RoomDesign;
}

const MAX = 6;
type Change = (patch: Partial<RoomDesign>) => void;

// ---------------------------------------------------------------- small controls

function Choice({ label, value, options, onChange }: { label: string; value: string; options: Record<string, string>; onChange: (v: string) => void }) {
  // a plain select also opens in full screen
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value)} className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  // the picker reports every step of a drag; the room is rebuilt when it rests
  const [now, setNow] = React.useState(value);
  const [from, setFrom] = React.useState(value);
  if (from !== value) {
    setFrom(value);
    setNow(value);
  }
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border shadow-xs focus-within:ring-2 focus-within:ring-ring" style={{ background: now }} title={label}>
      <input
        type="color"
        aria-label={label}
        value={now}
        onChange={(e) => {
          const v = e.currentTarget.value;
          setNow(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(v), 250);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.currentTarget.checked)} className="accent-[var(--primary)]" />
      {label}
    </label>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground">{title}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- the design as a list

function DesignList({ design, group, change }: { design: RoomDesign; group: RoomGroup; change: Change }) {
  const { feature, ceiling, light, curtain } = design;
  const item = (i: number, patch: Partial<DesignItem> | null) => change({ furniture: design.furniture.flatMap((f, k) => (k !== i ? [f] : patch ? [{ ...f, ...patch }] : [])) });
  const missing = Object.entries(DESIGN_ITEMS).filter(([id, x]) => x.rooms.includes(group) && !design.furniture.some((f) => f.item === id || ["sofa", "bed-"].some((k) => id.startsWith(k) && f.item.startsWith(k))));
  return (
    <div className="space-y-3">
      <Row title="Walls">
        <Choice label="Wall finish" value={design.wall.material} options={WALL_MATERIALS} onChange={(material) => change({ wall: { ...design.wall, material } })} />
        <Colour label="Wall colour" value={design.wall.color} onChange={(color) => change({ wall: { ...design.wall, color } })} />
      </Row>
      <Row title="Feature wall">
        <Choice label="Feature wall place" value={feature.place} options={group === "living" ? { none: "None", tv: "Behind the TV", sofa: "Behind the sofa" } : group === "bedroom" ? { none: "None", bed: "Behind the bed" } : { none: "None" }} onChange={(v) => change({ feature: { ...feature, place: v as typeof feature.place } })} />
        {feature.place !== "none" && (
          <>
            <Choice label="Feature wall style" value={feature.style} options={{ plain: "Plain", panels: "Panels", fluted: "Fluted", moulding: "Mouldings", mural: "Palm mural, framed", arch: "Niche, rounded top" }} onChange={(v) => change({ feature: { ...feature, style: v as typeof feature.style } })} />
            <div className="flex w-full gap-1.5">
              <Choice label="Feature wall material" value={feature.material} options={WALL_MATERIALS} onChange={(material) => change({ feature: { ...feature, material } })} />
              <Colour label="Feature wall colour" value={feature.color} onChange={(color) => change({ feature: { ...feature, color } })} />
            </div>
            {feature.style !== "arch" && <div className="flex w-full gap-1.5">
              <Choice
                label="Centre slab"
                value={feature.centre?.material ?? "none"}
                options={{ none: "No centre slab", ...Object.fromEntries(Object.entries(WALL_MATERIALS).map(([k, v]) => [k, `Centre: ${v}`])) }}
                onChange={(m) => change({ feature: { ...feature, centre: m === "none" ? null : { material: m, color: feature.centre?.color ?? "#e6e2db" } } })}
              />
              {feature.centre && <Colour label="Centre slab colour" value={feature.centre.color} onChange={(color) => change({ feature: { ...feature, centre: { ...feature.centre!, color } } })} />}
            </div>}
            {((feature.centre && feature.style !== "arch") || feature.style === "mural") && <Tick label={feature.style === "mural" ? "Hidden light in the frame" : "Hidden light beside the slab"} on={feature.glow} onChange={(glow) => change({ feature: { ...feature, glow } })} />}
          </>
        )}
      </Row>
      <Row title="Floor">
        <Choice
          label="Floor"
          value={design.floor?.material ?? "keep"}
          options={{ keep: "As in the requirements", ...FLOOR_MATERIALS }}
          onChange={(m) => change({ floor: m === "keep" ? null : { material: m, color: design.floor?.color ?? "#d9cdbb" } })}
        />
        {design.floor && <Colour label="Floor colour" value={design.floor.color} onChange={(color) => change({ floor: { ...design.floor!, color } })} />}
      </Row>
      <Row title="Ceiling and light">
        <Choice label="Ceiling" value={ceiling.style} options={{ plain: "Flat ceiling", cove: "False ceiling, cove", tray: "False ceiling, tray", round: "False ceiling, rounded" }} onChange={(v) => change({ ceiling: { ...ceiling, style: v as typeof ceiling.style } })} />
        <Colour label="Ceiling colour" value={ceiling.color} onChange={(color) => change({ ceiling: { ...ceiling, color } })} />
        <div className="flex w-full gap-1.5">
          <Choice label="Light colour" value={light.tone} options={{ warm: "Warm light", neutral: "Neutral light", cool: "Cool light" }} onChange={(v) => change({ light: { ...light, tone: v as typeof light.tone } })} />
          <Choice label="Lamp" value={light.fixture} options={{ none: "No hanging lamp", pendant: "Pendant", chandelier: "Chandelier", globes: "Glass globes" }} onChange={(v) => change({ light: { ...light, fixture: v as typeof light.fixture } })} />
        </div>
        <div className="flex w-full gap-4">
          {ceiling.style !== "plain" && <Tick label="Hidden light" on={ceiling.glow} onChange={(glow) => change({ ceiling: { ...ceiling, glow } })} />}
          <Tick label="Spotlights" on={ceiling.spots} onChange={(spots) => change({ ceiling: { ...ceiling, spots } })} />
        </div>
      </Row>
      <Row title="Curtains">
        <Choice label="Curtains" value={curtain.style} options={{ none: "None", sheer: "Sheer", drapes: "Drapes", layered: "Sheer and drapes", blinds: "Blinds", slats: "Wooden slats" }} onChange={(v) => change({ curtain: { ...curtain, style: v as typeof curtain.style } })} />
        <Colour label="Curtain colour" value={curtain.color} onChange={(color) => change({ curtain: { ...curtain, color } })} />
      </Row>
      <Row title="Furniture">
        {design.furniture.map((f, i) => {
          const info = DESIGN_ITEMS[f.item];
          if (!info) return null;
          return (
            <div key={f.item} className="w-full rounded-lg border p-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-medium">{info.name}</span>
                <span className="flex items-center gap-1">
                  {info.max > 1 && <Choice label={`Number of ${info.name}`} value={String(f.count)} options={Object.fromEntries(Array.from({ length: info.max }, (_, k) => [String(k + 1), `× ${k + 1}`]))} onChange={(v) => item(i, { count: Number(v) })} />}
                  <button type="button" aria-label={`Remove ${info.name}`} onClick={() => item(i, null)} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </div>
              <div className="flex gap-1.5">
                {f.item.startsWith("sofa") && (
                  <Choice label="Sofa size" value={f.item} options={{ "sofa-2": "2 seater", "sofa-3": "3 seater", "sofa-l": "L-shape" }} onChange={(v) => item(i, { item: v })} />
                )}
                {f.item.startsWith("bed-") && <Choice label="Bed size" value={f.item} options={{ "bed-king": "King", "bed-queen": "Queen", "bed-single": "Single" }} onChange={(v) => item(i, { item: v })} />}
                {Object.keys(info.styles).length > 1 && <Choice label={`${info.name} style`} value={f.style} options={info.styles} onChange={(style) => item(i, { style })} />}
                {info.materials.length > 1 && <Choice label={`${info.name} material`} value={f.material} options={Object.fromEntries(info.materials.map((m) => [m, FURNITURE_MATERIALS[m]]))} onChange={(material) => item(i, { material })} />}
                <Colour label={`${info.name} colour`} value={f.color} onChange={(color) => item(i, { color })} />
                {info.second && <Colour label={`${info.name}: ${info.second.toLowerCase()} colour`} value={f.second ?? "#efece6"} onChange={(second) => item(i, { second })} />}
              </div>
            </div>
          );
        })}
        {missing.length > 0 && (
          <label className="flex w-full items-center gap-1.5 text-muted-foreground">
            <Plus className="size-3.5" />
            <Choice
              label="Add furniture"
              value=""
              options={{ "": "Add furniture…", ...Object.fromEntries(missing.map(([id, x]) => [id, x.name])) }}
              onChange={(id) => {
                const x = DESIGN_ITEMS[id];
                if (x) change({ furniture: [...design.furniture, { item: id, count: 1, style: Object.keys(x.styles)[0], material: x.materials[0], color: "#c9bca8" }] });
              }}
            />
          </label>
        )}
        <span className="flex items-center gap-1.5">
          <Colour label="Cushion colour" value={design.accent || "#a5673f"} onChange={(accent) => change({ accent })} /> Cushions
        </span>
      </Row>
    </div>
  );
}

// ---------------------------------------------------------------- what it costs

/** BOQ total with and without the design, priced by the same service as the BOQ. */
function CostChange({ plans, before, intake }: { plans: FloorPlan[]; before: FloorPlan[]; intake?: ProjectIntake | null }) {
  const ready = !!intake?.location?.city && !!intake.property?.subtype;
  const key = (p: FloorPlan[]) => JSON.stringify(p.map((x) => [x.id, x.designs, x.objects]));
  const [settled, setSettled] = React.useState({ plans, before });
  React.useEffect(() => {
    const t = setTimeout(() => setSettled({ plans, before }), 900);
    return () => clearTimeout(t);
  }, [plans, before]);
  const total = async (p: FloorPlan[]) => Number((await api.estimates.preview(intake!, p)).summary.grand_total);
  const a = useQuery({ queryKey: ["design-cost", key(settled.before)], queryFn: () => total(settled.before), enabled: ready, staleTime: 60_000, retry: false });
  const b = useQuery({ queryKey: ["design-cost", key(settled.plans)], queryFn: () => total(settled.plans), enabled: ready, staleTime: 60_000, retry: false });
  if (!ready) return <p className="text-muted-foreground">The cost shows here once the project has a city and building type.</p>;
  if (a.isError || b.isError) return <p className="text-muted-foreground">Cost not available: {errorMessage(a.error ?? b.error)}</p>;
  if (a.data === undefined || b.data === undefined || settled.plans !== plans) return <p className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Working out the cost…</p>;
  const d = b.data - a.data;
  return (
    <div>
      <p className="flex justify-between font-medium">
        <span>BOQ total</span>
        <span className="tabular">{d >= 0 ? "+" : "−"} {formatINR(Math.abs(d))}</span>
      </p>
      <p className="text-[11px] text-muted-foreground">Panelling, curtains, lights and new furniture use sample rates until you enter yours.</p>
    </div>
  );
}

// ---------------------------------------------------------------- panel

export function DesignPanel({
  nav,
  plan,
  plans,
  shownPlans,
  intake,
  projectId,
  draft,
  setDraft,
  onKeep,
  onClose,
  shot,
  clear,
}: {
  clear: number;
  nav: WalkNav;
  /** Plan of the storey you walk on, without the draft. */
  plan: FloorPlan;
  plans: FloorPlan[];
  /** Plans with the draft applied. */
  shownPlans: FloorPlan[];
  intake?: ProjectIntake | null;
  projectId?: string;
  draft: Draft | null;
  setDraft: (d: Draft | null) => void;
  /** Puts the changed plan into the project. */
  onKeep?: (planId: string, change: (p: FloorPlan) => FloorPlan) => Promise<void>;
  onClose: () => void;
  shot: (scale: number) => string | null | undefined;
}) {
  React.useSyncExternalStore(nav.subscribe, nav.snapshot, nav.snapshot);
  const { user } = useAuth();
  const may = canEdit(user);
  const roomId = draft?.design.room_id ?? nav.pose?.room ?? null;
  const here = plan.rooms.find((r) => r.id === roomId);
  const possible = plan.rooms.filter((r) => canDesign(r.kind) && r.polygon.length >= 3);
  const room = here && canDesign(here.kind) ? here : null;
  const group = groupOf(room?.kind ?? "") ?? "living";
  const saved = room ? designOf(plan, room.id) : undefined;
  const design = draft?.design ?? saved;

  const status = useQuery({ queryKey: ["designs", "status"], queryFn: api.designs.status, staleTime: 60_000, retry: false });
  const [pictures, setPictures] = React.useState<ReferencePicture[]>([]);
  const [busy, setBusy] = React.useState<{ what: "files" | "read" | "compare" | "keep"; part?: number } | null>(null);
  const [notes, setNotes] = React.useState<{ title: string; list: string[] } | null>(null);
  const [view, setView] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);

  // pictures kept with the design come back when the panel is opened again
  const kept = (saved?.references ?? []).join();
  const keptPictures = useQuery({
    queryKey: ["designs", "references", kept],
    queryFn: async () => Promise.all(kept.split(",").map(async (id) => picture(await api.files.blob(id), id))),
    enabled: !!kept,
    staleTime: Infinity,
    retry: false,
  });
  const shownPictures = pictures.length ? pictures : (keptPictures.data ?? []);

  const all = React.useRef<ReferencePicture[]>([]);
  React.useEffect(() => () => all.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length) return;
    setBusy({ what: "files" });
    const got: ReferencePicture[] = [];
    try {
      for (const f of list) {
        const free = MAX - pictures.length - got.length;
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
    all.current.push(...got);
    setPictures((p) => [...p, ...got].slice(0, MAX));
    setBusy(null);
  };

  const start = (d: Omit<RoomDesign, "room_id">) => {
    if (!room) return;
    const design = tidyDesign({ ...d, room_id: room.id });
    setDraft({ planId: plan.id, design });
    setView(null);
    const { left } = applyDesign(plan, design, clear);
    if (left.length) toast.info("Some pieces do not fit", { description: `${left.join(", ")}: no free place that keeps doors and walking space clear.` });
    // look at it from the best corner once it is there
    setTimeout(() => nav.goRoom?.(room.id), 150);
  };

  const read = async () => {
    if (!room) return;
    setBusy({ what: "read" });
    setNotes(null);
    try {
      const xs = room.polygon.map((p) => p.x);
      const ys = room.polygon.map((p) => p.y);
      const size = `${GROUP_NAME[group]}, ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} m, ${polygonArea(room.polygon).toFixed(0)} m²`;
      const r = await api.designs.read(shownPictures.map((p) => p.blob), size);
      start(r.design);
      if (r.not_covered.length) setNotes({ title: "In your pictures, but not in the 3D library yet", list: r.not_covered });
    } catch (e) {
      toast.error("Couldn't read the pictures", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const capture = () => {
    const url = shot(1);
    if (url) setView(url);
    return url;
  };

  const compare = async () => {
    const url = capture();
    if (!url || !design) return;
    setBusy({ what: "compare" });
    try {
      const now = await photo(await (await fetch(url)).blob(), "room");
      all.current.push(now);
      const r = await api.designs.compare(shownPictures.map((p) => p.blob), [now.blob], design);
      setNotes({ title: r.differences.length ? "Corrected after comparing" : "It matches your pictures", list: r.differences });
      setDraft({ planId: plan.id, design: tidyDesign({ ...r.design, room_id: design.room_id }) });
    } catch (e) {
      toast.error("Couldn't compare", { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const keep = async () => {
    if (!draft || !onKeep) return;
    setBusy({ what: "keep" });
    try {
      let references = draft.design.references;
      if (projectId && pictures.length) references = (await Promise.all(pictures.map((p) => api.designs.keepReference(projectId, p.blob, p.name)))).map((r) => r.id);
      else if (saved && !references.length) references = saved.references;
      const design = { ...draft.design, references };
      await change((p) => applyDesign(p, design, clear).plan, "Design saved");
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
    if (!design) return;
    setDraft({ planId: plan.id, design: { ...design, ...patch } });
  };

  return (
    <section aria-label="Room design" className="absolute bottom-3 right-3 top-28 z-10 flex w-80 max-w-[calc(100%-1.5rem)] flex-col rounded-xl border bg-card/95 text-xs shadow-lg backdrop-blur">
      <header className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          <Wand2 className="size-4 text-primary" /> {room ? `Design: ${room.name}` : "Design a room"}
        </span>
        <button type="button" aria-label="Close design" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {!room ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">{possible.length ? "Living rooms, bedrooms and passages can be designed. Go to:" : "This floor has no living room, bedroom or passage. Set the room types in 2D first."}</p>
            {possible.map((r) => (
              <Button key={r.id} size="sm" variant="outline" onClick={() => nav.goRoom?.(r.id)}>
                {r.name}
              </Button>
            ))}
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="font-medium">1. Reference photos or video</p>
              <div
                className="grid grid-cols-3 gap-1.5"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy) void addFiles(e.dataTransfer.files);
                }}
              >
                {shownPictures.map((p) => (
                  <div key={p.id} className="group relative aspect-[4/3] overflow-hidden rounded-md border">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
                    <img src={p.url} alt={p.name} className="size-full object-cover" />
                    {pictures.includes(p) && (
                      <button type="button" aria-label="Remove picture" onClick={() => setPictures((l) => l.filter((x) => x !== p))} className="absolute right-0.5 top-0.5 rounded bg-black/60 p-0.5 text-white">
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                ))}
                {pictures.length < MAX && (
                  <button
                    type="button"
                    disabled={!!busy || !may}
                    onClick={() => input.current?.click()}
                    className={cn("flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed text-muted-foreground transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60", !shownPictures.length && "col-span-3 aspect-[3/1]")}
                  >
                    {busy?.what === "files" ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                    {busy?.what === "files" ? (busy.part ? `Picking frames ${Math.round(busy.part * 100)}%` : "Opening…") : shownPictures.length ? "Add" : "Add photos or a video"}
                  </button>
                )}
              </div>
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
              {status.data && !status.data.ready ? (
                <p className="rounded-md bg-warning/10 p-2 text-muted-foreground">Reading pictures is not switched on yet: it needs a Claude API key. The ready-made looks below work without it.</p>
              ) : (
                <>
                  <Button size="sm" className="w-full" disabled={!shownPictures.length || !!busy || !may || !status.data?.ready} onClick={() => void read()}>
                    {busy?.what === "read" ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy?.what === "read" ? "Reading the design…" : "Build this design in my room"}
                  </Button>
                  <p className="text-[11px] text-muted-foreground">Sends these pictures to Claude (Anthropic). Each reading is charged to your Claude account.</p>
                </>
              )}
            </div>

            <div className="space-y-2">
              <p className="font-medium">Or start from a look</p>
              <div className="grid grid-cols-2 gap-1.5">
                {LOOKS.filter((l) => l.room === group).map((l) => (
                  <button key={l.id} type="button" disabled={!may || !!busy} onClick={() => (setNotes(null), start(l.design))} title={l.design.summary} className="rounded-lg border p-1.5 text-left transition hover:border-primary/50 hover:bg-accent/40 disabled:opacity-60">
                    <span className="mb-1 flex h-6 overflow-hidden rounded">
                      {[l.design.wall.color, l.design.feature.color, l.design.floor!.color, l.design.furniture[0].color, l.design.furniture[1].second ?? l.design.accent].map((c, i) => (
                        <span key={i} className="flex-1" style={{ background: c }} />
                      ))}
                    </span>
                    {l.name}
                  </button>
                ))}
              </div>
            </div>

            {notes && (
              <div className="rounded-md bg-muted/60 p-2">
                <p className="font-medium">{notes.title}</p>
                {notes.list.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                    {notes.list.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {design && (
              <>
                <div className="space-y-2">
                  <p className="font-medium">2. The design</p>
                  {design.summary && <p className="text-muted-foreground">{design.summary}</p>}
                  <button type="button" aria-expanded={editing} onClick={() => setEditing((v) => !v)} className="flex items-center gap-1 text-primary hover:underline">
                    <ChevronDown className={cn("size-3.5 transition", editing && "rotate-180")} /> {editing ? "Hide the list" : "Change materials, colours, furniture"}
                  </button>
                  {editing && (
                    <fieldset className="min-w-0" disabled={!may || !!busy}>
                      <DesignList design={design} group={group} change={edit} />
                    </fieldset>
                  )}
                </div>

                {shownPictures.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-medium">3. Compare with your picture</p>
                    {view && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {[shownPictures[0].url, view].map((u, i) => (
                          <figure key={i}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- a local picture */}
                            <img src={u} alt={i ? "Your room" : "Reference"} className="aspect-[4/3] w-full rounded-md border object-cover" />
                            <figcaption className="mt-0.5 text-center text-[11px] text-muted-foreground">{i ? "Your room" : "Reference"}</figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={capture}>
                        <GitCompareArrows /> Side by side
                      </Button>
                      {status.data?.ready && (
                        <Button size="sm" variant="outline" disabled={!!busy || !may} onClick={() => void compare()} title="Claude compares this view with your pictures and corrects the design. Charged to your Claude account.">
                          {busy?.what === "compare" ? <Loader2 className="animate-spin" /> : <Sparkles />} Improve match
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
            <p className="text-[11px] text-muted-foreground">Powered by Poly Haven and ambientCG materials and models.</p>
          </>
        )}
      </div>

      {room && (draft || saved) && (
        <footer className="space-y-2 border-t p-3">
          {draft && <CostChange plans={shownPlans} before={plans} intake={intake} />}
          <div className="flex gap-1.5">
            {draft ? (
              <>
                <Button size="sm" className="flex-1" disabled={!may || !onKeep || !!busy} onClick={() => void keep()}>
                  {busy?.what === "keep" ? <Loader2 className="animate-spin" /> : <Check />} Keep this design
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => (setDraft(null), setNotes(null), setView(null))}>
                  Discard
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
    </section>
  );
}
