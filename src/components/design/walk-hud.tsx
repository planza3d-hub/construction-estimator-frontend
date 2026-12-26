"use client";
// Walkthrough HUD: jump to any room, see where you are on a mini-map (click it
// to go there), and read what the cursor is pointing at – name and size of the
// furniture, door, window or room.
import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, DoorOpen, MapPin, Navigation, Play, RotateCcw, RotateCw, Ruler, Square } from "lucide-react";
import { flooringFor, FINISH_LABEL, type FinishesLike } from "@/components/plan3d/flooring";
import { FLOOR_MATERIALS, designOf } from "@/lib/design/room-design";
import type { FloorPlan, Point } from "@/lib/types";
import { pointAlongWall, polygonArea, polygonCentroid, projectOnSegment } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { forwardOf, type WalkNav } from "./walk-nav";

function useNav(nav: WalkNav) {
  React.useSyncExternalStore(nav.subscribe, nav.snapshot, nav.snapshot);
  return nav;
}

type Room = FloorPlan["rooms"][number];

/** Rooms of the same name (two balconies) are numbered so each can be told apart. */
function roomLabel(plan: FloorPlan, r: Room): string {
  const same = plan.rooms.filter((x) => x.name === r.name);
  return same.length > 1 ? `${r.name} ${same.indexOf(r) + 1}` : r.name;
}

/** Room chips along the top: where you are, and one click to walk into any room. */
export function RoomBar({ nav, plan }: { nav: WalkNav; plan: FloorPlan }) {
  const n = useNav(nav);
  const label = (r: Room) => roomLabel(plan, r);
  const rooms = React.useMemo(
    () => {
      const bySize = plan.rooms.filter((r) => r.polygon.length >= 3).sort((a, b) => polygonArea(b.polygon) - polygonArea(a.polygon));
      // rooms of one name keep their numbers in order: Toilet 1 before Toilet 2
      const sameName = (n: string) => plan.rooms.filter((x) => x.name === n && x.polygon.length >= 3);
      return bySize.map((r, i) => sameName(r.name)[bySize.slice(0, i).filter((x) => x.name === r.name).length]);
    },
    [plan.rooms],
  );
  const here = n.pose?.room ?? null;
  const row = React.useRef<HTMLDivElement>(null);
  // the room you are in stays in sight
  React.useEffect(() => {
    const box = row.current;
    const chip = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && chip) box.scrollTo({ left: chip.offsetLeft - box.offsetLeft - (box.clientWidth - chip.clientWidth) / 2, behavior: "smooth" });
  }, [here]);
  if (!rooms.length) return null;
  return (
    <div className="absolute left-1/2 top-14 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center rounded-lg border bg-card/90 p-0.5 shadow-lg backdrop-blur">
      <span className="flex shrink-0 items-center gap-1 px-2 text-[11px] font-medium text-muted-foreground">
        <Navigation className="size-3.5" /> Go to
      </span>
      {/* one line: rooms that do not fit slide in from the side */}
      <div ref={row} className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]" onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}>
      {rooms.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-current={here === r.id || undefined}
          onClick={() => nav.goRoom?.(r.id)}
          className={cn(
            "h-6.5 shrink-0 rounded-md px-2.5 text-xs font-medium transition",
            here === r.id ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-accent",
          )}
          title={`Walk to ${label(r)} (${polygonArea(r.polygon).toFixed(1)} m²)`}
        >
          {label(r)}
        </button>
      ))}
      </div>
      <button
        type="button"
        onClick={() => (n.tour ? nav.stopTour?.() : nav.startTour?.())}
        aria-pressed={!!n.tour}
        className="ml-1 flex h-6.5 shrink-0 items-center gap-1 rounded-md bg-primary-soft px-2.5 text-xs font-semibold text-primary-soft-foreground transition hover:opacity-80"
        title={n.tour ? "Stop the tour here" : "Walk through every room automatically"}
      >
        {n.tour ? <Square className="size-3" /> : <Play className="size-3.5" />}
        {n.tour ? `Stop tour ${n.tour.i}/${n.tour.n}` : "Guided tour"}
      </button>
    </div>
  );
}

/** Mini-map: the storey from above, you as a dot with a view cone. Click anywhere to walk there. */
export function MiniMap({ nav, plan, className }: { nav: WalkNav; plan: FloorPlan; className?: string }) {
  const n = useNav(nav);
  const svg = React.useRef<SVGSVGElement>(null);
  const [open, setOpen] = React.useState(() => typeof window === "undefined" || window.innerWidth >= 640);
  const pts = plan.walls.flatMap((w) => [w.start, w.end]);
  if (!pts.length) return null;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn("flex h-8 items-center gap-1.5 rounded-md border bg-card/90 px-2.5 text-xs font-medium shadow-lg backdrop-blur hover:bg-accent", className)}>
        <MapPin className="size-3.5 text-primary" /> Map
      </button>
    );
  const pad = 1;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const w = x1 - x0;
  const h = y1 - y0;
  const Y = (y: number) => y0 + y1 - y;
  const s = Math.max(w, h) / 40;
  const pose = n.pose;
  const here = pose?.room;
  const hereRoom = plan.rooms.find((r) => r.id === here);
  const toPlan = (e: React.MouseEvent): Point | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: q.x, y: y0 + y1 - q.y };
  };
  let cone: string | null = null;
  if (pose) {
    const f = forwardOf(pose.yaw);
    const spread = 0.55;
    const r = s * 4.5;
    const a = { x: f.x * Math.cos(spread) - f.y * Math.sin(spread), y: f.x * Math.sin(spread) + f.y * Math.cos(spread) };
    const b = { x: f.x * Math.cos(-spread) - f.y * Math.sin(-spread), y: f.x * Math.sin(-spread) + f.y * Math.cos(-spread) };
    cone = `M ${pose.p.x} ${Y(pose.p.y)} L ${pose.p.x + a.x * r} ${Y(pose.p.y + a.y * r)} A ${r} ${r} 0 0 0 ${pose.p.x + b.x * r} ${Y(pose.p.y + b.y * r)} Z`;
  }
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card/90 shadow-lg backdrop-blur", className)}>
      <div className="flex w-36 items-center justify-between gap-2 border-b px-2 @5xl:w-52 short:w-36! py-1 text-[11px] font-medium">
        <span className="flex min-w-0 items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{hereRoom ? roomLabel(plan, hereRoom) : "Outside"}</span>
        </span>
        <span className="hidden shrink-0 text-muted-foreground @5xl:inline short:hidden!">{n.moving ? "Walking…" : "Click to go"}</span>
        <button type="button" aria-label="Hide the map" title="Hide the map" onClick={() => setOpen(false)} className="-mr-1 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground">
          <ChevronDown className="size-4" />
        </button>
      </div>
      <svg
        ref={svg}
        viewBox={`${x0} ${y0} ${w} ${h}`}
        className="block h-24 w-36 cursor-crosshair @5xl:h-40 @5xl:w-52 short:h-24! short:w-36!"
        role="img"
        aria-label="Mini-map – click to walk there"
        onClick={(e) => {
          const p = toPlan(e);
          if (p) nav.go?.(p);
        }}
      >
        {plan.rooms.map((r) => {
          const c = polygonCentroid(r.polygon);
          return (
            <g key={r.id}>
              <polygon
                points={r.polygon.map((p) => `${p.x},${Y(p.y)}`).join(" ")}
                className={here === r.id ? "fill-primary/20" : "fill-muted/60 hover:fill-primary/10"}
              >
                <title>{roomLabel(plan, r)}</title>
              </polygon>
              <text x={c.x} y={Y(c.y)} fontSize={s * 1.15} textAnchor="middle" dominantBaseline="middle" className="pointer-events-none fill-muted-foreground">
                {roomLabel(plan, r).length > 12 ? roomLabel(plan, r).slice(0, 11) + "…" : roomLabel(plan, r)}
              </text>
            </g>
          );
        })}
        {plan.walls.map((wl) => (
          <line key={wl.id} x1={wl.start.x} y1={Y(wl.start.y)} x2={wl.end.x} y2={Y(wl.end.y)} stroke="currentColor" strokeWidth={Math.max(wl.thickness, s * 0.35)} className="text-foreground/70" strokeLinecap="square" />
        ))}
        {pose && (
          <g className="pointer-events-none">
            {cone && <path d={cone} className="fill-primary/25" />}
            <circle cx={pose.p.x} cy={Y(pose.p.y)} r={s * 0.9} className="fill-primary stroke-white" strokeWidth={s * 0.3} />
          </g>
        )}
      </svg>
    </div>
  );
}

/** Label next to the cursor: what you are pointing at, and its size. */
export function HoverTag({ nav }: { nav: WalkNav }) {
  const n = useNav(nav);
  const h = n.hover;
  if (!h) return null;
  const Icon = h.kind === "door" ? DoorOpen : h.kind === "floor" ? MapPin : Ruler;
  const hint = h.kind === "floor" ? "Click to walk here" : h.kind === "door" ? "Click to walk through" : "Click to go and look";
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-lg border bg-card/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur"
      style={{ left: Math.min(h.x + 16, h.w - 220), top: Math.min(h.y + 18, h.h - 70) }}
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <Icon className="size-3.5 text-primary" /> {h.label}
      </p>
      {h.detail && <p className="tabular mt-0.5 text-muted-foreground">{h.detail}</p>}
      <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

/** Name and size of the room you stand in, on two short lines. */
export function RoomShort({ nav, plan }: { nav: WalkNav; plan: FloorPlan }) {
  const id = useNav(nav).pose?.room ?? null;
  const room = plan.rooms.find((r) => r.id === id);
  if (!room) return <p className="font-semibold">Outside</p>;
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const ft = (m: number) => {
    const inches = Math.round(m / 0.0254);
    return `${Math.floor(inches / 12)}'${inches % 12}"`;
  };
  return (
    <div className="min-w-0">
      <p className="truncate font-semibold">{roomLabel(plan, room)}</p>
      <p className="tabular truncate text-[11px] text-muted-foreground">
        {ft(Math.max(...xs) - Math.min(...xs))} × {ft(Math.max(...ys) - Math.min(...ys))} · {Math.round(polygonArea(room.polygon) * 10.7639)} sqft
      </p>
    </div>
  );
}

/** Facts about the room you stand in. */
export function RoomFacts({ nav, plan, ceiling, finishes }: { nav: WalkNav; plan: FloorPlan; ceiling: number; finishes?: FinishesLike | null }) {
  const id = useNav(nav).pose?.room ?? null;
  const facts = React.useMemo(() => {
    const room = plan.rooms.find((r) => r.id === id);
    if (!room) return null;
    const xs = room.polygon.map((p) => p.x);
    const ys = room.polygon.map((p) => p.y);
    const area = polygonArea(room.polygon);
    const count = { door: 0, window: 0 };
    for (const o of plan.openings) {
      const w = plan.walls.find((x) => x.id === o.wall_id);
      if (!w) continue;
      const at = pointAlongWall(w, o.position);
      const near = Math.min(...room.polygon.map((a, i) => projectOnSegment(at, a, room.polygon[(i + 1) % room.polygon.length]).distance));
      if (near > w.thickness / 2 + 0.1) continue;
      count[o.kind === "window" || o.kind === "ventilator" ? "window" : "door"]++;
    }
    const finish = flooringFor(room.kind, finishes);
    const floor = designOf(plan, room.id)?.floor;
    const designed = floor ? FLOOR_MATERIALS[floor.material] : undefined;
    const open = room.kind === "balcony" || room.kind === "terrace" || room.kind === "verandah";
    return {
      name: roomLabel(plan, room),
      rows: [
        ["Area", `${area.toFixed(1)} m² · ${Math.round(area * 10.7639)} sqft`],
        ["Size", `${(Math.max(...xs) - Math.min(...xs)).toFixed(2)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} m`],
        ...(open ? [] : [["Ceiling", `${ceiling.toFixed(2)} m`]]),
        ["Floor", designed ?? (finish ? FINISH_LABEL[finish] : "–")],
        ["Doors · windows", `${count.door} · ${count.window}`],
      ],
    };
  }, [id, plan, ceiling, finishes]);
  if (!facts) return <p className="text-muted-foreground">{plan.rooms.length ? "You are outside. Pick a room above to go in." : "No closed rooms yet. In 2D, join the ends of the walls so they close a room."}</p>;
  return (
    <div>
      <p className="mb-1 font-semibold">{facts.name}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {facts.rows.map(([k, v], i) => (
          <React.Fragment key={k}>
            <dt className={cn("text-muted-foreground", i > 4 && "hidden")}>{k}</dt>
            <dd className={cn("tabular text-right", i > 4 && "hidden")}>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}

/** Buttons to walk and turn with the mouse or a finger: hold to keep moving. */
export function WalkPad({ nav }: { nav: WalkNav }) {
  const button = (key: string, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-8 touch-none max-sm:size-10 select-none items-center justify-center rounded-lg text-foreground transition hover:bg-accent active:bg-primary active:text-primary-foreground [&_svg]:size-4"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        nav.hold?.(key, true);
      }}
      onPointerUp={() => nav.hold?.(key, false)}
      onPointerCancel={() => nav.hold?.(key, false)}
      onLostPointerCapture={() => nav.hold?.(key, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {icon}
    </button>
  );
  return (
    <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-xl max-sm:grid max-sm:grid-cols-3 @max-xl:bottom-18 border bg-card/90 p-1 shadow-lg backdrop-blur" role="group" aria-label="Walk">
      {button("q", "Turn left", <RotateCcw />)}
      {button("w", "Walk forward", <ArrowUp />)}
      {button("e", "Turn right", <RotateCw />)}
      {button("a", "Step left", <ArrowLeft />)}
      {button("s", "Walk back", <ArrowDown />)}
      {button("d", "Step right", <ArrowRight />)}
    </div>
  );
}

/** One-line message, e.g. when there is no way to where you clicked. */
export function WalkNotice({ nav }: { nav: WalkNav }) {
  const text = useNav(nav).notice;
  if (!text) return null;
  return (
    <p role="status" className="pointer-events-none absolute bottom-16 left-1/2 max-sm:bottom-28 -translate-x-1/2 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-lg">
      {text}
    </p>
  );
}
