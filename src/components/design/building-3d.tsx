"use client";
// The whole building in 3D: every floor stacked at its storey height, with
// plinth, slabs, roof + parapet, site objects, sky and sun.
import * as React from "react";
import dynamic from "next/dynamic";
import { Aperture, Armchair, Box as BoxIcon, Building2, Camera, ChevronDown, ChevronUp, Columns3, Eye, Footprints, HardHat, Layers, Lightbulb, LightbulbOff, Maximize, Minimize, Orbit, Palette, Pause, Play, Sun, Wand2 } from "lucide-react";
import type { FloorPlan, FrontDesign, ProjectIntake, StructuralModel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import { heightsFromIntake } from "@/components/plan3d/model";
import type { BuildingSceneProps, ViewPreset } from "./building-scene";
import { STAGES, type Stage } from "./structure-3d";
import { trendOf } from "@/lib/trends/designs";
import { WalkNav } from "./walk-nav";
import { HoverTag, MiniMap, RoomBar, RoomFacts, RoomShort, WalkNotice, WalkPad } from "./walk-hud";
import { applyDesign } from "@/lib/design/room-design";
import { DesignPanel, type Draft } from "./design-panel";
import { sampleHome } from "@/lib/design/sample-home";
import { storeys } from "@/lib/design/storeys";
import { applyFront } from "@/lib/design/front-apply";
import { FrontPanel } from "./front-panel";
import { LIGHTS, RealPhoto, type PhotoSession, type TakePhoto } from "./real-photo";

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
  conceptFloor,
  trend,
  colours,
  like,
  visitor,
  startFront,
  startWalking,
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
  /** The plan (id) that room is on. */
  conceptFloor?: string | null;
  /** Design of the trends page (id) to put on that room, and its colour combination. */
  trend?: string | null;
  colours?: string | null;
  like?: string | null;
  /** The customer looks around: nothing to design, no structure. */
  visitor?: boolean;
  /** Start before the house with the front elevation panel open; the id of a look puts it on. */
  startFront?: string | null;
  startWalking?: boolean;
}) {
  const [designing, setDesigning] = React.useState(!!concept);
  const [fronting, setFronting] = React.useState(!!startFront && !concept);
  const [frontDraft, setFrontDraft] = React.useState<FrontDesign | null>(null);
  const [drafts, setDrafts] = React.useState<Draft[]>([]);
  const setDraft = React.useCallback(
    (planId: string, roomId: string, design: Draft["design"] | null) =>
      setDrafts((l) => {
        const i = l.findIndex((d) => d.planId === planId && d.design.room_id === roomId);
        if (!design) return i < 0 ? l : l.filter((_, k) => k !== i);
        return i < 0 ? [...l, { planId, design }] : l.map((d, k) => (k === i ? { planId, design } : d));
      }),
    [],
  );
  // a design being tried out is shown in the room, not yet in the plan
  // room height below the slab, for built-in furniture
  const clear = Math.max(2.2, Math.min(intake?.building?.ground_floor_height ?? 3, intake?.building?.typical_floor_height ?? 3) - (intake?.structure?.slab_thickness ?? 0.125));
  const roomed = React.useMemo(() => (drafts.length ? kept.map((p) => drafts.reduce((q, d) => (d.planId === p.id ? applyDesign(q, d.design, clear).plan : q), p)) : kept), [kept, drafts, clear]);
  const plans = React.useMemo(() => (frontDraft ? applyFront(roomed, frontDraft) : roomed), [roomed, frontDraft]);
  const list = React.useMemo(() => storeys(plans, intake), [plans, intake]);
  const heights = React.useMemo(() => heightsFromIntake(intake), [intake]);
  const [showUpTo, setShowUpTo] = React.useState(list.length);
  const upTo = Math.min(showUpTo, list.length);
  const [roof, setRoof] = React.useState(true);
  const [hour, setHour] = React.useState(10.5);
  const [wall, setWall] = React.useState(WALL_COLOURS[0].value);
  const [preset, setPreset] = React.useState<ViewPreset>(concept ? "walk" : startFront ? "front" : startWalking ? "walk" : "aerial");
  const [orbit, setOrbit] = React.useState(false);
  const [frontTour, setFrontTour] = React.useState(false);
  const stopFrontTour = React.useCallback(() => setFrontTour(false), []);
  const [token, setToken] = React.useState(0);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [walkFloor, setWalkFloor] = React.useState(() => {
    const on = list.findIndex((s) => s.plan.id === conceptFloor);
    return on >= 0 ? on : Math.max(0, list.findIndex((s) => s.plan.rooms.some((r) => r.id === concept)));
  });
  const [lightsOn, setLightsOn] = React.useState(true);
  const walking = preset === "walk";
  // rooms without furniture get samples while walking; the plan and the BOQ never see them
  const [samples, setSamples] = React.useState(true);
  const sampled = React.useMemo(() => {
    if (!walking) return null;
    const plansWith = new Map(plans.map((p) => [p.id, sampleHome(p, clear)]));
    const count = (p: FloorPlan) => (p.objects?.length ?? 0) + (p.designs?.length ?? 0);
    if (!plans.some((p) => count(plansWith.get(p.id) ?? p) > count(p))) return null;
    return list.map((s) => ({ ...s, plan: plansWith.get(s.plan.id) ?? s.plan }));
  }, [walking, plans, list, clear]);
  const shown = walking && samples && sampled ? sampled : list;
  // on a phone the boxes start folded
  const [info, setInfo] = React.useState(() => typeof window === "undefined" || window.innerWidth >= 640);
  // while walking the box is two lines; the rest opens on request, so the room can be seen
  const [more, setMore] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const [full, setFull] = React.useState(false);
  React.useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current && !!root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const [walkNav] = React.useState(() => {
    const nav = new WalkNav();
    const on = concept ? (list.find((s) => s.plan.id === conceptFloor) ?? list.find((s) => s.plan.rooms.some((r) => r.id === concept))) : null;
    if (concept && on) {
      const t = trendOf(trend);
      const main = !t || t.kind === "front" ? [] : t.pieces?.length ? [t.pieces[0].name] : t.kind === "tv" ? ["tv-unit"] : t.kind === "wardrobe" ? ["wardrobe"] : [];
      nav.arrive = { plan: on.plan.id, room: concept, main };
    }
    return nav;
  });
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
    stopFrontTour();
    setStructView(true);
    setStage(0);
    setPlaying(true);
  };
  const [webgl] = React.useState(() => (typeof window === "undefined" ? true : hasWebGL()));
  const shot = React.useRef<BuildingSceneProps["shotRef"]["current"]>(null);

  const takePhoto = React.useRef<TakePhoto>(null);
  const [photo, setPhoto] = React.useState<PhotoSession | null>(null);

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

  const hide = (
    <button type="button" aria-label="Hide this box" title="Hide this box" onClick={() => (walking ? setMore(false) : setInfo(false))} className="-mr-1 ml-1 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground">
      <ChevronDown className="size-4" />
    </button>
  );
  const time = `${Math.floor(hour) % 12 || 12}:${hour % 1 ? "30" : "00"} ${hour < 12 ? "AM" : "PM"}`;

  // the bars stay over the view, not over the concept panel
  const panel = walking ? designing : fronting;
  const beside = cn("pointer-events-none absolute inset-0 [&>*]:pointer-events-auto", panel && "@4xl:right-[23.5rem]");

  return (
    <div ref={root} className="@container relative size-full overflow-hidden bg-background">
      {/* beside the concept panel, so nothing of the room is hidden */}
      <div className={cn("absolute inset-0", panel && "@4xl:right-[23.5rem]", !walking && fronting && "max-sm:bottom-[54%]")}>
      <Scene
        storeys={walking ? shown : list.slice(0, upTo)}
        allStoreys={shown}
        roof={walking || (roof && upTo === list.length)}
        ceilingOnTop={walking || roof}
        walkFloor={walkFloor}
        onWalkFloor={setWalkFloor}
        lightsOn={photo?.hour === LIGHTS.Lamps || lightsOn}
        heights={heights}
        finishes={intake?.finishes ?? null}
        hour={photo?.hour ?? hour}
        wallColour={wall}
        preset={preset}
        orbit={orbit}
        frontTour={frontTour}
        stopFrontTour={stopFrontTour}
        frameToken={token}
        shotRef={shot}
        photoRef={takePhoto}
        takingPhoto={!!photo}
        structure={structure}
        stage={structView && !walking ? stage : undefined}
        walkNav={walkNav}
      />
      </div>

      {walking && list[Math.min(walkFloor, list.length - 1)] && (
        <>
          <div className={beside}>
            <RoomBar nav={walkNav} plan={list[Math.min(walkFloor, list.length - 1)].plan} />
            <WalkPad nav={walkNav} />
          </div>
          {designing ? (
            <DesignPanel
              clear={clear}
              nav={walkNav}
              first={concept}
              trend={trend}
              colours={colours}
              like={like}
              plan={kept.find((p) => p.id === list[Math.min(walkFloor, list.length - 1)].plan.id) ?? kept[0]}
              plans={kept}
              shownPlans={plans}
              intake={intake}
              projectId={projectId}
              drafts={drafts}
              setDraft={setDraft}
              onKeep={onPlanEdit}
              onClose={() => (setDesigning(false), setDrafts([]))}
              shot={(scale) => shot.current?.(scale)}
            />
          ) : (
          <MiniMap nav={walkNav} plan={list[Math.min(walkFloor, list.length - 1)].plan} className="absolute bottom-3 right-3 @6xl:bottom-12" />
          )}
          <HoverTag nav={walkNav} />
          <WalkNotice nav={walkNav} />
        </>
      )}

      {!walking && fronting && (
        <FrontPanel
              priced={!trend}
          plans={kept}
          intake={intake}
          heights={heights}
          title={title}
          projectId={projectId}
          startLook={startFront}
          draft={frontDraft}
          setDraft={setFrontDraft}
          onKeep={onPlanEdit}
          onClose={() => (setFronting(false), setFrontDraft(null))}
          face={() => (stopFrontTour(), setPreset("front"), setRoof(true), setShowUpTo(list.length), setToken((t) => t + 1))}
          hour={hour}
          setHour={setHour}
          shot={(scale) => shot.current?.(scale)}
        />
      )}

      {photo && <RealPhoto take={takePhoto} session={photo} inside={walking} title={title} onHour={(hour) => setPhoto({ ...photo, hour })} onClose={() => setPhoto(null)} />}

      {/* view toolbar */}
      <div className={beside}>
      <div className="absolute left-1/2 top-3 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl [scrollbar-width:none] border bg-card/90 p-0.5 shadow-lg backdrop-blur">
        <div className="flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Camera">
          {(
            [
              ["aerial", "Aerial"],
              ["front", "Front"],
              ["street", "Street"],
              ["top", "Top"],
              ["walk", "Walk inside · 6 ft"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              role="radio"
              aria-checked={preset === v}
              onClick={() => {
                stopFrontTour();
                setOrbit(false);
                setPreset(v);
                setDrafts([]);
                setDesigning(false);
                if (v === "walk") setFronting(false);
                setToken((t) => t + 1);
              }}
              className={cn("h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition", preset === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mx-0.5 h-5 w-px bg-border" />
        {!walking && (
          <Button
            variant={frontTour ? "default" : "soft"}
            size="sm"
            className="h-7 whitespace-nowrap px-2 text-xs"
            aria-pressed={frontTour}
            title={frontTour ? "Stop at this angle" : "See the complete front elevation from both sides"}
            onClick={() => {
              if (frontTour) return stopFrontTour();
              setPlaying(false);
              setStructView(false);
              setOrbit(false);
              setPaletteOpen(false);
              setRoof(true);
              setShowUpTo(list.length);
              setPreset("front");
              setFrontTour(true);
            }}
          >
            {frontTour ? <><Pause /> Stop tour</> : <><Play /> Front tour</>}
          </Button>
        )}
        {!walking && !visitor && (
          <Button
            variant={fronting ? "soft" : "default"}
            size="sm"
            className="h-7 px-2.5 text-xs"
            aria-pressed={fronting}
            onClick={() => {
              stopFrontTour();
              setOrbit(false);
              setStructView(false);
              setPlaying(false);
              setPaletteOpen(false);
              if (fronting) setFrontDraft(null);
              else {
                setPreset("front");
                setToken((t) => t + 1);
              }
              setFronting(!fronting);
            }}
          >
            <Building2 /> Front elevation
          </Button>
        )}
        {!walking && !visitor && !fronting && (
          <Tooltip content={structView ? "Back to the finished building" : "Structure: footings, columns, beams"}>
            <Button
              variant={structView ? "soft" : "ghost"}
              size="sm"
              className="h-7 px-2 text-xs"
              aria-pressed={structView}
              onClick={() => {
                stopFrontTour();
                setPlaying(false);
                setStructView((v) => !v);
              }}
            >
              <Columns3 /> Structure
            </Button>
          </Tooltip>
        )}
        {walking && !visitor && (
          <Button variant={designing ? "soft" : "default"} size="sm" className="h-7 px-2.5 text-xs" aria-pressed={designing} onClick={() => (setDesigning((v) => !v), setDrafts([]))}>
            <Wand2 /> Room concepts
          </Button>
        )}
        {walking && (
          <Tooltip content={lightsOn ? "Switch room lights off" : "Switch room lights on"}>
            <Button variant={lightsOn ? "soft" : "ghost"} size="icon-sm" aria-pressed={lightsOn} aria-label="Room lights" onClick={() => setLightsOn((v) => !v)}>
              {lightsOn ? <Lightbulb /> : <LightbulbOff />}
            </Button>
          </Tooltip>
        )}
        {walking && sampled && (
          <Tooltip content={samples ? "Hide the sample furniture" : visitor ? "Show sample furniture" : "Show sample furniture (not in your plan or BOQ)"}>
            <Button variant={samples ? "soft" : "ghost"} size="icon-sm" aria-pressed={samples} aria-label="Sample furniture" onClick={() => setSamples((v) => !v)}>
              <Armchair />
            </Button>
          </Tooltip>
        )}
        {!walking && (
          <Tooltip content={orbit ? "Stop orbit" : "Slowly orbit the building"}>
            <Button variant={orbit ? "soft" : "ghost"} size="icon-sm" aria-pressed={orbit} aria-label="Orbit" onClick={() => { stopFrontTour(); setOrbit((v) => !v); }}>
              <Orbit />
            </Button>
          </Tooltip>
        )}
        {!visitor && !walking && !plans[0]?.front && (
          <Tooltip content="Exterior colour">
            <Button variant={paletteOpen ? "soft" : "ghost"} size="icon-sm" aria-label="Exterior colour" onClick={() => setPaletteOpen((v) => !v)}>
              <Palette />
            </Button>
          </Tooltip>
        )}
        <Tooltip content="A photo of this view with real light, like from a camera">
          <Button
            variant="soft"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              stopFrontTour();
              setOrbit(false);
              setPlaying(false);
              walkNav.stopTour?.();
              setPhoto({ view: shot.current?.(1) ?? null, hour: null });
            }}
          >
            <Aperture /> Real photo
          </Button>
        </Tooltip>
        <Tooltip content="Save image (HD)">
          <Button variant="ghost" size="icon-sm" aria-label="Save image" onClick={() => snapshot(2)}>
            <Camera />
          </Button>
        </Tooltip>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => snapshot(4)} title="Save a large 4K-class image for presentations">
          4K
        </Button>
        <Tooltip content={full ? "Leave full screen (Esc)" : "Full screen"}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Full screen"
            aria-pressed={full}
            onClick={() => void (full ? document.exitFullscreen() : root.current?.requestFullscreen())?.catch(() => undefined)}
          >
            {full ? <Minimize /> : <Maximize />}
          </Button>
        </Tooltip>
      </div>
      </div>

      {paletteOpen && (
        <div className="absolute left-1/2 top-16 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border bg-card/95 p-2 shadow-lg backdrop-blur">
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
      )}

      {/* floors + sun panel */}
      {walking && !more && list[Math.min(walkFloor, list.length - 1)] && (
        <div className={cn("absolute bottom-3 left-3 flex max-w-[calc(100%-11rem)] items-center gap-2 rounded-xl border bg-card/90 p-1.5 pl-2.5 text-xs shadow-lg backdrop-blur", designing && "max-sm:hidden")}>
          <RoomShort nav={walkNav} plan={list[Math.min(walkFloor, list.length - 1)].plan} />
          {list.length > 1 && (
            <div className="flex max-w-40 shrink-0 gap-0.5 overflow-x-auto border-l pl-2 [scrollbar-width:none]" role="group" aria-label="Floor">
              {list.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={i === walkFloor}
                  onClick={() => (setWalkFloor(i), setToken((t) => t + 1))}
                  title={`Go to ${s.label}`}
                  className={cn("h-7 min-w-7 shrink-0 rounded-md border px-1.5 tabular-nums transition", i === walkFloor ? "border-primary/40 bg-primary-soft font-semibold text-primary-soft-foreground" : "text-muted-foreground hover:bg-accent")}
                >
                  {i === 0 ? "G" : i}
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => (setMore(true), setInfo(true))} aria-label="More about this room" title="More: ceiling, floor, doors, time of day" className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground">
            <ChevronUp className="size-4" />
          </button>
        </div>
      )}
      {!walking && !info && !frontTour && (
        <Button variant="outline" size="sm" className={cn("absolute bottom-3 left-3 h-8 bg-card/90 px-2.5 text-xs shadow-lg backdrop-blur", fronting && "hidden")} onClick={() => setInfo(true)}>
          <ChevronUp /> Floors and sun
        </Button>
      )}
      <div className={cn((walking ? !more : !info || frontTour) && "hidden", "absolute bottom-3 left-3 w-52 space-y-2 rounded-xl border bg-card/90 p-2.5 text-xs @4xl:w-64 @4xl:space-y-3 @4xl:p-3 short:w-52! short:space-y-2! short:p-2.5! shadow-lg backdrop-blur", panel && (walking ? "max-sm:hidden" : "hidden"))}>
        {walking ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between font-medium">
              <span className="flex items-center gap-1.5">
                <Footprints className="size-3.5 text-muted-foreground" /> 6 ft eye level
              </span>
              <span className="ml-auto truncate text-muted-foreground">{list[Math.min(walkFloor, list.length - 1)]?.label}</span>
              {hide}
            </div>
            <div className="flex flex-wrap gap-1">
              {list.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setWalkFloor(i);
                    setToken((t) => t + 1);
                  }}
                  title={`Go to ${s.label}`}
                  className={cn("h-6 min-w-6 rounded-md border px-1.5 tabular-nums transition", i === walkFloor ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:bg-accent")}
                >
                  {i === 0 ? "G" : i}
                </button>
              ))}
            </div>
            <button type="button" className="mt-2 text-primary hover:underline" onClick={() => setToken((t) => t + 1)}>
              Back to the entrance
            </button>
            <div className="mt-2 border-t pt-2">
              <RoomFacts nav={walkNav} plan={list[Math.min(walkFloor, list.length - 1)].plan} ceiling={list[Math.min(walkFloor, list.length - 1)].ftf - 0.15} finishes={intake?.finishes ?? null} />
            </div>
            {sampled && samples && <p className="mt-2 text-[11px] text-muted-foreground short:hidden">{visitor ? "Furniture is only a sample, to show the size of the rooms" : "Rooms without a design show sample furniture, which is not in the BOQ"}</p>}
          </div>
        ) : (
        <div>
          <div className="mb-1.5 flex items-center justify-between font-medium">
            <span className="flex items-center gap-1.5">
              <Layers className="size-3.5 text-muted-foreground" /> Floors shown
            </span>
            <span className="ml-auto truncate text-muted-foreground">{upTo === list.length ? "All" : list[upTo - 1]?.label}</span>
            {hide}
          </div>
          <div className="flex flex-wrap gap-1">
            {list.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setShowUpTo(i + 1)}
                title={`Show up to ${s.label}`}
                className={cn("h-6 min-w-6 rounded-md border px-1.5 tabular-nums transition", i < upTo ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:bg-accent")}
              >
                {i === 0 ? "G" : i}
              </button>
            ))}
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-muted-foreground">
            <input type="checkbox" checked={roof} onChange={(e) => setRoof(e.currentTarget.checked)} className="accent-[var(--primary)]" />
            Roof and ceilings (untick to look inside)
          </label>
        </div>
        )}
        <div>
          <div className="mb-1.5 flex items-center justify-between font-medium">
            <span className="flex items-center gap-1.5">
              <Sun className="size-3.5 text-muted-foreground" /> Time of day
            </span>
            <span className="tabular-nums text-muted-foreground">{time}</span>
          </div>
          <Slider value={[hour]} min={6.5} max={19.5} step={0.5} onValueChange={([v]) => setHour(v)} aria-label="Time of day" />
          <div className="mt-2 flex gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label="Lighting presets">
            {Object.entries(LIGHTS).map(([name, at]) => (
              <button
                key={name}
                type="button"
                aria-pressed={at === hour && (!walking || name !== "Lamps" || lightsOn)}
                className="h-6 flex-1 rounded-md px-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm @4xl:text-[11px]"
                onClick={() => {
                  setHour(at);
                  if (walking && name === "Lamps") setLightsOn(true);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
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
      <div className={cn("pointer-events-none absolute bottom-3 right-3 items-center gap-1.5 rounded-md bg-card/80 px-2 py-1 text-[11px] text-muted-foreground backdrop-blur", walking ? (designing ? "hidden" : "hidden @6xl:flex") : fronting ? "hidden" : "hidden sm:flex")}>
        <Eye className="size-3" />{" "}
        {walking ? "Click to walk · drag to look · scroll or WASD to move" : <><span className="pointer-coarse:hidden">Drag to turn · right-drag to move · scroll to zoom</span><span className="hidden pointer-coarse:inline">One finger turns · two fingers move and zoom</span></>}
      </div>
    </div>
  );
}
