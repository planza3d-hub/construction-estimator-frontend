"use client";
// The whole building in 3D: every floor stacked at its storey height, with
// plinth, slabs, roof + parapet, site objects, sky and sun.
import * as React from "react";
import dynamic from "next/dynamic";
import { Box as BoxIcon, Building2, Camera, Columns3, DoorOpen, HardHat, Layers, Map as MapIcon, Maximize, Minimize, Moon, Orbit, Palette, Pause, Play, SlidersHorizontal, Sun, Wand2 } from "lucide-react";
import type { FloorPlan, ProjectIntake, StructuralModel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { heightsFromIntake } from "@/components/plan3d/plan-3d-view";
import type { BuildingSceneProps, ViewPreset } from "./building-scene";
import { STAGES, type Stage } from "./structure-3d";
import { WalkNav } from "./walk-nav";
import { HereName, HoverTag, PlanMap, RoomFacts, RoomRibbon, TourButton, WalkNotice, WalkPad } from "./walk-hud";
import { Dock, DockButton, DockSwitch, FloorChips, useQuiet, type DockPanel } from "./view-dock";
import { applyDesign } from "@/lib/design/room-design";
import { DesignPanel, type Draft } from "./design-panel";
import { sampleFurniture } from "@/lib/design/auto-furnish";

const Scene = dynamic(() => import("./building-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center bg-gradient-to-b from-sky-100 to-emerald-50 dark:from-zinc-900 dark:to-zinc-950">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <BoxIcon className="size-4 animate-pulse" /> Building the 3D model…
      </div>
    </div>
  ),
});

export const WALL_COLOURS = [
  { name: "Ivory", value: "#efe7d8" },
  { name: "White", value: "#f6f5f1" },
  { name: "Sandstone", value: "#d9c4a2" },
  { name: "Terracotta", value: "#c4774f" },
  { name: "Sage", value: "#a9b8a0" },
  { name: "Slate", value: "#7c8590" },
  { name: "Sky", value: "#b9cfdc" },
];

const VIEWS: [ViewPreset, string][] = [
  ["aerial", "Aerial"],
  ["street", "Street"],
  ["top", "Top"],
  ["walk", "Walk inside"],
];

/** One-press times of day (hour). */
const DAY: [string, number][] = [
  ["Morning", 8],
  ["Noon", 12.5],
  ["Sunset", 18],
  ["Night", 19.5],
];

export interface Storey {
  key: string;
  plan: FloorPlan;
  /** Floor level (m) of this storey. */
  z: number;
  /** Floor-to-floor height. */
  ftf: number;
  index: number;
  label: string;
}

/** Expand plans (with `levels` repeats) into storeys with elevations. */
export function storeys(plans: FloorPlan[], intake?: ProjectIntake | null): Storey[] {
  const plinth = intake?.building?.plinth_height ?? 0.45;
  const gf = intake?.building?.ground_floor_height ?? intake?.building?.typical_floor_height ?? 3.0;
  const tf = intake?.building?.typical_floor_height ?? 3.0;
  const out: Storey[] = [];
  let z = plinth;
  plans.forEach((plan) => {
    const n = Math.max(1, plan.levels || 1);
    for (let k = 0; k < n; k++) {
      const ftf = out.length === 0 ? gf : tf;
      out.push({ key: `${plan.id}#${k}`, plan, z, ftf, index: out.length, label: n > 1 ? `${plan.name} (${k + 1}/${n})` : plan.name });
      z += ftf;
    }
  });
  return out;
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Building3D({
  plans: kept,
  intake,
  title,
  structure,
  onReviewStructure,
  projectId,
  onPlanEdit,
  concept,
}: {
  plans: FloorPlan[];
  intake?: ProjectIntake | null;
  title: string;
  /** The frame the BOQ prices (columns, beams, footings). */
  structure?: StructuralModel;
  onReviewStructure?: () => void;
  projectId?: string;
  /** Changes a plan of the project (a kept room design). */
  onPlanEdit?: (planId: string, change: (p: FloorPlan) => FloorPlan) => Promise<void>;
  /** Start inside this room (id) with the concept panel open. */
  concept?: string | null;
}) {
  const [designing, setDesigning] = React.useState(!!concept);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  // a design being tried out is shown in the room, not yet in the plan
  // room height below the slab, for built-in furniture
  const clear = Math.max(2.2, Math.min(intake?.building?.ground_floor_height ?? 3, intake?.building?.typical_floor_height ?? 3) - (intake?.structure?.slab_thickness ?? 0.125));
  const plans = React.useMemo(() => (draft ? kept.map((p) => (p.id === draft.planId ? applyDesign(p, draft.design, clear).plan : p)) : kept), [kept, draft, clear]);
  const list = React.useMemo(() => storeys(plans, intake), [plans, intake]);
  const heights = React.useMemo(() => heightsFromIntake(intake), [intake]);
  const [showUpTo, setShowUpTo] = React.useState(list.length);
  const upTo = Math.min(showUpTo, list.length);
  const [roof, setRoof] = React.useState(true);
  const [hour, setHour] = React.useState(10.5);
  const [wall, setWall] = React.useState(WALL_COLOURS[0].value);
  const [preset, setPreset] = React.useState<ViewPreset>(concept ? "walk" : "aerial");
  const [orbit, setOrbit] = React.useState(false);
  const [token, setToken] = React.useState(0);
  const [walkFloor, setWalkFloor] = React.useState(() => Math.max(0, list.findIndex((s) => s.plan.rooms.some((r) => r.id === concept))));
  const [lightsOn, setLightsOn] = React.useState(true);
  const walking = preset === "walk";
  // rooms without furniture get samples while walking; the plan and the BOQ never see them
  const [samples, setSamples] = React.useState(true);
  const sampled = React.useMemo(() => {
    if (!walking) return null;
    const byPlan = new Map(plans.map((p) => [p.id, sampleFurniture(p)]));
    if (![...byPlan.values()].some((o) => o.length)) return null;
    const plansWith = new Map(plans.map((p) => [p.id, { ...p, objects: [...(p.objects ?? []), ...(byPlan.get(p.id) ?? [])] }]));
    return list.map((s) => ({ ...s, plan: plansWith.get(s.plan.id) ?? s.plan }));
  }, [walking, plans, list]);
  const shown = walking && samples && sampled ? sampled : list;
  const root = React.useRef<HTMLDivElement>(null);
  const [full, setFull] = React.useState(false);
  const [panel, setPanel] = React.useState<DockPanel | null>(null);
  // arrow buttons for fingers; with a mouse a click on the floor does it
  const [pad, setPad] = React.useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const { quiet, first, ...stir } = useQuiet(walking && !panel);
  React.useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current && !!root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const [walkNav] = React.useState(() => new WalkNav());
  // walk to the room asked for as soon as the visitor stands in the building
  React.useEffect(() => {
    if (!concept) return;
    let tries = 0;
    const t = setInterval(() => {
      if (walkNav.pose?.room === concept || tries > 5) return clearInterval(t);
      // the walker starts again at the entrance while the model is still loading
      if (!walkNav.goRoom || !walkNav.pose || walkNav.moving) return;
      tries++;
      walkNav.goRoom(concept);
    }, 600);
    return () => clearInterval(t);
  }, [concept, walkNav]);
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Escape") setPanel(null);
      if (e.key.toLowerCase() === "m" && walking && !e.ctrlKey && !e.metaKey && !e.altKey) setPanel((p) => (p === "map" ? null : "map"));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [walking]);
  // structure view: construction stages from foundation to the finished building
  const [structView, setStructView] = React.useState(false);
  const [stage, setStage] = React.useState<Stage>(2);
  const [playing, setPlaying] = React.useState(false);
  React.useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setStage((st) => {
        if (st >= 4) {
          setPlaying(false);
          return 4;
        }
        return (st + 1) as Stage;
      });
    }, 1800);
    return () => clearInterval(t);
  }, [playing]);
  const play = () => {
    setStructView(true);
    setStage(0);
    setPlaying(true);
  };
  const [webgl] = React.useState(() => (typeof window === "undefined" ? true : hasWebGL()));
  const shot = React.useRef<BuildingSceneProps["shotRef"]["current"]>(null);

  const [seenLen, setSeenLen] = React.useState(list.length);
  if (seenLen !== list.length) {
    setSeenLen(list.length);
    setShowUpTo(list.length);
  }

  const empty = list.every((s) => s.plan.walls.length === 0 && !(s.plan.objects?.length));

  const snapshot = (scale: number) => {
    const url = shot.current?.(scale);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w-]+/g, "_") || "design"}_3d${scale > 1 ? `_${scale}x` : ""}.png`;
    a.click();
  };

  if (!webgl) return <div className="flex size-full items-center justify-center p-6 text-sm text-muted-foreground">3D needs WebGL, which this browser has turned off.</div>;
  if (empty)
    return (
      <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center">
        <BoxIcon className="size-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Draw walls or place items in 2D to see the building here.</p>
      </div>
    );

  const time = `${Math.floor(hour) % 12 || 12}:${hour % 1 ? "30" : "00"} ${hour < 12 ? "AM" : "PM"}`;

  const here = list[Math.min(walkFloor, list.length - 1)];
  const toggle = (p: DockPanel) => setPanel((v) => (v === p ? null : p));
  const look = (v: ViewPreset) => {
    setPreset(v);
    setDraft(null);
    setDesigning(false);
    setPanel(null);
    setToken((t) => t + 1);
  };

  return (
    <div
      ref={root}
      className="@container relative size-full overflow-hidden bg-background"
      {...stir}
      onPointerDownCapture={(e) => {
        stir.onPointerMove(e);
        if (!(e.target as HTMLElement).closest("[data-dock]")) setPanel(null);
      }}
    >
      {/* beside the concept panel, so nothing of the room is hidden */}
      <div className={cn("absolute inset-0", walking && designing && "@4xl:right-[23.5rem]")}>
      <Scene
        storeys={walking ? shown : list.slice(0, upTo)}
        allStoreys={shown}
        roof={walking || (roof && upTo === list.length)}
        ceilingOnTop={walking || roof}
        walkFloor={walkFloor}
        lightsOn={lightsOn}
        heights={heights}
        finishes={intake?.finishes ?? null}
        hour={hour}
        wallColour={wall}
        preset={preset}
        orbit={orbit}
        frameToken={token}
        shotRef={shot}
        structure={structure}
        stage={structView && !walking ? stage : undefined}
        walkNav={walkNav}
      />
      </div>

      {walking && designing && (
        <DesignPanel
          clear={clear}
          nav={walkNav}
          first={concept}
          plan={kept.find((p) => p.id === (draft?.planId ?? here.plan.id)) ?? kept[0]}
          plans={kept}
          shownPlans={plans}
          intake={intake}
          projectId={projectId}
          draft={draft}
          setDraft={setDraft}
          onKeep={onPlanEdit}
          onClose={() => (setDesigning(false), setDraft(null))}
          shot={(scale) => shot.current?.(scale)}
        />
      )}

      {/* over the view, never over the concept panel */}
      <div className={cn("@container pointer-events-none absolute inset-0", walking && designing && "sm:right-[23.5rem]")}>
        {walking && (
          <>
            <RoomRibbon nav={walkNav} plan={here.plan} className={cn("pointer-events-auto absolute left-1/2 top-3 -translate-x-1/2 transition-opacity duration-500", quiet && "pointer-events-none opacity-0", designing && "max-sm:hidden")} />
            <HoverTag nav={walkNav} />
            {pad && <WalkPad nav={walkNav} className={designing ? "max-sm:hidden" : undefined} />}
            <WalkNotice nav={walkNav} />
          </>
        )}
        <Dock
          quiet={quiet}
          top={walking && designing}
          resting={walking ? <HereName nav={walkNav} plan={here.plan} /> : null}
          hint={walking ? (first ? "Click the floor to walk · drag to look around" : null) : "Drag to turn · right-drag to move · scroll to zoom"}
          panel={
            panel === "map" && walking ? (
              <div className="w-[min(32rem,100%)] space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-auto text-[13px] font-semibold">Where to?</span>
                  {list.length > 1 && (
                    <FloorChips
                      list={list}
                      on={(i) => i === walkFloor}
                      title={(l) => `Go to ${l}`}
                      pick={(i) => {
                        setWalkFloor(i);
                        setToken((t) => t + 1);
                      }}
                    />
                  )}
                  <button type="button" className="flex h-7 items-center gap-1 rounded-full px-2.5 font-medium hover:bg-accent" onClick={() => (setToken((t) => t + 1), setPanel(null))}>
                    <DoorOpen className="size-3.5" /> Entrance
                  </button>
                </div>
                <div className="grid items-center gap-3 @lg:grid-cols-[1fr_12.5rem]">
                  <PlanMap nav={walkNav} plan={here.plan} onGo={() => setPanel(null)} />
                  <RoomFacts nav={walkNav} plan={here.plan} ceiling={here.ftf - 0.15} finishes={intake?.finishes ?? null} />
                </div>
              </div>
            ) : panel === "floors" && !walking ? (
              <div className="w-64 space-y-2.5">
                <div className="flex items-center justify-between font-medium">
                  Floors shown <span className="text-muted-foreground">{upTo === list.length ? "All" : list[upTo - 1]?.label}</span>
                </div>
                <FloorChips list={list} on={(i) => i < upTo} title={(l) => `Show up to ${l}`} pick={(i) => setShowUpTo(i + 1)} />
                <DockSwitch label="Roof and ceilings" checked={roof} onChange={setRoof} />
              </div>
            ) : panel === "light" ? (
              <div className="w-64 space-y-3">
                <div className="flex items-center justify-between font-medium">
                  Time of day <span className="tabular text-muted-foreground">{time}</span>
                </div>
                <Slider value={[hour]} min={6.5} max={19.5} step={0.5} onValueChange={([v]) => setHour(v)} aria-label="Time of day" />
                <div className="grid grid-cols-4 gap-1">
                  {DAY.map(([label, h]) => (
                    <button key={label} type="button" aria-pressed={hour === h} onClick={() => setHour(h)} className={cn("h-7 rounded-full text-[11px] font-medium transition", hour === h ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
                      {label}
                    </button>
                  ))}
                </div>
                {walking && <DockSwitch label="Room lights" checked={lightsOn} onChange={setLightsOn} />}
              </div>
            ) : panel === "colour" && !walking ? (
              <div className="flex items-center gap-1.5">
                {WALL_COLOURS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.name}
                    aria-label={`Exterior ${c.name}`}
                    onClick={() => setWall(c.value)}
                    className={cn("size-7 rounded-full border shadow-sm transition hover:scale-110", wall === c.value && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
                    style={{ background: c.value }}
                  />
                ))}
                <label className="relative size-7 cursor-pointer overflow-hidden rounded-full border bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Custom">
                  <input type="color" value={wall} onChange={(e) => setWall(e.currentTarget.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom exterior colour" />
                </label>
              </div>
            ) : panel === "photo" ? (
              <div className="grid w-60 grid-cols-2 gap-1.5">
                {(
                  [
                    [2, "HD", "To share"],
                    [4, "4K", "To print or present"],
                  ] as const
                ).map(([scale, name, use]) => (
                  <button key={name} type="button" className="rounded-xl bg-muted/70 px-3 py-2 text-left transition hover:bg-accent" onClick={() => (snapshot(scale), setPanel(null))}>
                    <span className="block text-sm font-semibold">{name}</span>
                    <span className="text-[11px] text-muted-foreground">{use}</span>
                  </button>
                ))}
              </div>
            ) : panel === "leave" ? (
              <div className="flex gap-1">
                {VIEWS.filter(([v]) => v !== preset).map(([v, label]) => (
                  <button key={v} type="button" className="h-8 rounded-full px-3 font-medium hover:bg-accent" onClick={() => look(v)}>
                    {label}
                  </button>
                ))}
              </div>
            ) : panel === "more" && walking ? (
              <div className="w-64 space-y-2.5">
                {sampled && <DockSwitch label="Sample furniture" note="In rooms without a design. Not in your plan or BOQ." checked={samples} onChange={setSamples} />}
                <DockSwitch label="Arrow buttons" note="Walk with on-screen buttons. The W A S D keys work too." checked={pad} onChange={setPad} />
              </div>
            ) : null
          }
        >
          {walking ? (
            <>
              <DockButton label="View from outside" icon={<Building2 />} on={panel === "leave"} onClick={() => toggle("leave")} />
              <DockButton label="Map and rooms (M)" icon={<MapIcon />} text={<HereName nav={walkNav} plan={here.plan} />} on={panel === "map"} onClick={() => toggle("map")} />
              <TourButton nav={walkNav} className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition hover:bg-accent aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-foreground @max-md:[&_span]:hidden aria-pressed:[&_span]:inline!" />
              <button
                type="button"
                aria-pressed={designing}
                aria-label="Room concepts"
                title="Design this room from a picture or your words"
                onClick={() => (setDesigning((v) => !v), setDraft(null), setPanel(null))}
                className={cn("mx-0.5 flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition", designing ? "bg-primary-soft text-primary-soft-foreground" : "bg-brand text-brand-foreground hover:opacity-90")}
              >
                <Wand2 className="size-4" /> <span className="@max-lg:hidden">Room concepts</span>
              </button>
            </>
          ) : (
            <>
              <DockButton className="@lg:hidden" label="Change the view" icon={<Building2 />} text={VIEWS.find(([v]) => v === preset)?.[1]} on={panel === "leave"} onClick={() => toggle("leave")} />
              <div className="flex rounded-full bg-muted/80 p-0.5 @max-lg:hidden" role="radiogroup" aria-label="Camera">
                {VIEWS.map(([v, label]) => (
                  <button key={v} role="radio" aria-checked={preset === v} onClick={() => look(v)} className={cn("h-8 whitespace-nowrap rounded-full px-3 text-xs font-medium transition", preset === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                    {label}
                  </button>
                ))}
              </div>
              <DockButton label="Floors and roof" icon={<Layers />} on={panel === "floors"} onClick={() => toggle("floors")} />
              <DockButton
                label="Structure: footings, columns, beams"
                icon={<Columns3 />}
                on={structView}
                onClick={() => {
                  setPlaying(false);
                  setPanel(null);
                  setStructView((v) => !v);
                }}
              />
              <DockButton label={orbit ? "Stop turning" : "Turn slowly around the building"} icon={<Orbit />} on={orbit} onClick={() => setOrbit((v) => !v)} />
              <DockButton label="Exterior colour" icon={<Palette />} on={panel === "colour"} onClick={() => toggle("colour")} />
            </>
          )}
          <DockButton label="Sun and lights" icon={hour >= 18.5 ? <Moon /> : <Sun />} on={panel === "light"} onClick={() => toggle("light")} />
          <DockButton label="Save a picture" icon={<Camera />} on={panel === "photo"} onClick={() => toggle("photo")} />
          {walking && <DockButton label="More" icon={<SlidersHorizontal />} on={panel === "more"} onClick={() => toggle("more")} />}
          <DockButton label={full ? "Leave full screen (Esc)" : "Full screen"} icon={full ? <Minimize /> : <Maximize />} on={full} onClick={() => void (full ? document.exitFullscreen() : root.current?.requestFullscreen())?.catch(() => undefined)} />
        </Dock>
      </div>
      {structView && !walking && (
        <div className="absolute right-3 top-3 w-80 space-y-3 rounded-xl border bg-card/95 p-3 text-xs shadow-lg backdrop-blur">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              <HardHat className="size-4 text-primary" /> Structure
            </span>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => (playing ? setPlaying(false) : play())}>
              {playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play construction"}
            </Button>
          </div>
          <div className="grid grid-cols-[1.45fr_1fr_1fr_1fr_1.15fr] gap-0.5 rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Construction stage">
            {STAGES.map((label, i) => (
              <button
                key={label}
                role="radio"
                aria-checked={stage === i}
                onClick={() => {
                  setPlaying(false);
                  setStage(i as Stage);
                }}
                className={cn("h-7 truncate rounded-md px-1 text-[11px] font-medium transition", stage === i ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {label}
              </button>
            ))}
          </div>
          {structure ? (
            <>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-muted/60 py-1.5">
                  <p className="tabular text-sm font-semibold">{structure.floors[0]?.columns.length ?? 0}</p>
                  <p className="text-[10px] text-muted-foreground">columns (G)</p>
                </div>
                <div className="rounded-lg bg-muted/60 py-1.5">
                  <p className="tabular text-sm font-semibold">{structure.footings.length}</p>
                  <p className="text-[10px] text-muted-foreground">footings</p>
                </div>
                <div className="rounded-lg bg-muted/60 py-1.5">
                  <p className="tabular text-sm font-semibold">{Math.round(structure.floors.reduce((t, f) => t + f.beams.reduce((u, b) => u + b.length, 0), 0))} m</p>
                  <p className="text-[10px] text-muted-foreground">beams</p>
                </div>
              </div>
              {structure.footing_types.length > 0 && (
                <div className="space-y-0.5">
                  {structure.footing_types.map((t) => (
                    <div key={t.mark} className="flex justify-between tabular">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">{t.mark}</span>
                      <span className="text-muted-foreground">
                        {t.length.toFixed(2)} × {t.breadth.toFixed(2)} × {t.depth.toFixed(2)} m
                      </span>
                      <span>×{t.count}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                {structure.floors.some((f) => f.auto) ? "Lilac columns are auto-placed – " : ""}same frame the BOQ prices. SBC {Math.round(structure.sbc_kn_m2)} kN/m², zone{" "}
                {structure.seismic_zone}.
              </p>
            </>
          ) : (
            <p className="text-muted-foreground">Set the site and confirm the structure to see columns, beams and footings.</p>
          )}
          {onReviewStructure && (
            <Button size="sm" variant="outline" className="w-full" onClick={onReviewStructure}>
              <HardHat /> {structure ? "Edit structural design" : "Review structure"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
