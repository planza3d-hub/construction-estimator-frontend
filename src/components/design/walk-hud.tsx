"use client";
// What the walkthrough shows over the room: a compass strip with the rooms
// around you, the map of the floor, and what the cursor is pointing at. The
// buttons themselves are in `view-dock.tsx`.
import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, DoorOpen, MapPin, Play, RotateCcw, RotateCw, Ruler, Square } from "lucide-react";
import { flooringFor, FINISH_LABEL, type FinishesLike } from "@/components/plan3d/flooring";
import { FLOOR_MATERIALS, designOf } from "@/lib/design/room-design";
import type { FloorPlan } from "@/lib/types";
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

/** How far to either side (radians) the compass strip looks. */
const REACH = (105 * Math.PI) / 180;

/**
 * Compass strip: the rooms slide past as you turn, each where it really lies,
 * with its distance. One click walks there. Nearer rooms win when two would
 * cover each other; the map has them all.
 */
export function RoomRibbon({ nav, plan, className }: { nav: WalkNav; plan: FloorPlan; className?: string }) {
  const n = useNav(nav);
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(480);
  React.useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  const spots = React.useMemo(() => plan.rooms.filter((r) => r.polygon.length >= 3).map((r) => ({ id: r.id, label: roomLabel(plan, r), c: polygonCentroid(r.polygon) })), [plan]);
  const pose = n.pose;
  const shown: { id: string; label: string; metres: number; x: number; side: number }[] = [];
  if (pose) {
    const f = forwardOf(pose.yaw);
    const near = spots
      .filter((r) => r.id !== pose.room)
      .map((r) => {
        const d = { x: r.c.x - pose.p.x, y: r.c.y - pose.p.y };
        return { ...r, metres: Math.hypot(d.x, d.y), turn: Math.atan2(d.x * f.y - d.y * f.x, d.x * f.x + d.y * f.y) };
      })
      .sort((q, r) => q.metres - r.metres);
    for (const r of near) {
      const x = width / 2 + (r.turn / REACH) * (width / 2);
      const half = (r.label.length * 6.6 + 46) / 2;
      if (x - half < 6 || x + half > width - 6) continue;
      if (shown.some((o) => Math.abs(o.x - x) < half + o.side)) continue;
      shown.push({ id: r.id, label: r.label, metres: r.metres, x, side: half });
    }
  }
  if (!spots.length) return null;
  return (
    <nav
      ref={ref}
      aria-label="Rooms around you"
      className={cn("relative h-8 w-[min(34rem,calc(100%-1.5rem))] overflow-hidden rounded-full bg-card/75 text-xs backdrop-blur-md [mask-image:linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent)]", className)}
    >
      {/* degree marks that turn with you */}
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1 opacity-30"
        style={{
          backgroundImage: "repeating-linear-gradient(to right, currentColor 0 1px, transparent 1px 100%)",
          backgroundSize: `${(width * Math.PI) / 24 / (2 * REACH)}px 100%`,
          backgroundPositionX: `${width / 2 + ((pose?.yaw ?? 0) / REACH) * (width / 2)}px`,
        }}
      />
      <span aria-hidden className="absolute bottom-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-primary" />
      {shown.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => nav.goRoom?.(r.id)}
          title={`Walk to ${r.label}`}
          className="absolute top-0 flex h-7 -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2 font-medium text-foreground hover:text-primary focus-visible:outline-offset-[-2px]"
          style={{ left: r.x }}
        >
          {r.label} <span className="tabular text-[10px] font-normal text-muted-foreground">{Math.max(1, Math.round(r.metres))} m</span>
        </button>
      ))}
    </nav>
  );
}

/** The storey from above, you as a dot with a view cone. A click on a room walks into it. */
export function PlanMap({ nav, plan, onGo }: { nav: WalkNav; plan: FloorPlan; onGo?: () => void }) {
  const n = useNav(nav);
  const pts = plan.walls.flatMap((w) => [w.start, w.end]);
  if (!pts.length) return null;
  const pad = 0.4;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const Y = (y: number) => y0 + y1 - y;
  const s = Math.max(x1 - x0, y1 - y0) / 40;
  const pose = n.pose;
  let cone: string | null = null;
  if (pose) {
    const f = forwardOf(pose.yaw);
    const r = s * 5;
    const at = (t: number) => `${pose.p.x + (f.x * Math.cos(t) - f.y * Math.sin(t)) * r} ${Y(pose.p.y + (f.x * Math.sin(t) + f.y * Math.cos(t)) * r)}`;
    cone = `M ${pose.p.x} ${Y(pose.p.y)} L ${at(0.55)} A ${r} ${r} 0 0 1 ${at(-0.55)} Z`;
  }
  const enter = (id: string) => {
    nav.goRoom?.(id);
    onGo?.();
  };
  return (
    <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} className="block h-56 w-full short:h-44" role="group" aria-label="Map of this floor">
      {plan.rooms.map((r) => {
        const c = polygonCentroid(r.polygon);
        const label = roomLabel(plan, r);
        const lines = label.length > 8 ? label.split(" ") : [label];
        return (
          <g
            key={r.id}
            role="button"
            tabIndex={0}
            aria-label={`Walk to ${label}`}
            onClick={() => enter(r.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              enter(r.id);
            }}
            className="group cursor-pointer outline-none"
          >
            <polygon
              points={r.polygon.map((p) => `${p.x},${Y(p.y)}`).join(" ")}
              className={cn("transition-colors", pose?.room === r.id ? "fill-primary/30" : "fill-muted/60 group-hover:fill-primary/20 group-focus-visible:fill-primary/20")}
            />
            {lines.map((t, i) => (
              <text key={i} x={c.x} y={Y(c.y) + (i - (lines.length - 1) / 2) * s * 2} fontSize={s * 1.75} textAnchor="middle" dominantBaseline="middle" className="pointer-events-none fill-foreground font-medium">
                {t}
              </text>
            ))}
          </g>
        );
      })}
      {plan.walls.map((w) => (
        <line key={w.id} x1={w.start.x} y1={Y(w.start.y)} x2={w.end.x} y2={Y(w.end.y)} stroke="currentColor" strokeWidth={Math.max(w.thickness, s * 0.35)} className="pointer-events-none text-foreground/70" strokeLinecap="square" />
      ))}
      {pose && (
        <g className="pointer-events-none">
          {cone && <path d={cone} className="fill-primary/40" />}
          <circle cx={pose.p.x} cy={Y(pose.p.y)} r={s * 0.8} className="fill-primary stroke-card" strokeWidth={s * 0.3} />
        </g>
      )}
    </svg>
  );
}

/** Name of the room you stand in. */
export function HereName({ nav, plan }: { nav: WalkNav; plan: FloorPlan }) {
  const id = useNav(nav).pose?.room;
  const room = plan.rooms.find((r) => r.id === id);
  return <>{room ? roomLabel(plan, room) : "Outside"}</>;
}

/** Starts the guided tour, shows its progress, and stops it. */
export function TourButton({ nav, className }: { nav: WalkNav; className?: string }) {
  const { tour } = useNav(nav);
  return (
    <button type="button" aria-pressed={!!tour} onClick={() => (tour ? nav.stopTour?.() : nav.startTour?.())} title={tour ? "Stop the tour here" : "Walk through every room automatically"} className={className}>
      {tour ? <Square className="size-3.5" /> : <Play className="size-4" />}
      <span className="tabular whitespace-nowrap">{tour ? `Stop ${tour.i}/${tour.n}` : "Tour"}</span>
    </button>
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
  if (!facts) return <p className="text-muted-foreground">You are outside. Pick a room on the map to go in.</p>;
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{facts.name}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {facts.rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="tabular text-right">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}

/** Buttons to walk and turn with the mouse or a finger: hold to keep moving. */
export function WalkPad({ nav, className }: { nav: WalkNav; className?: string }) {
  const button = (key: string, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-9 touch-none select-none items-center justify-center rounded-lg text-foreground transition hover:bg-accent active:bg-primary active:text-primary-foreground [&_svg]:size-4"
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
    <div className={cn("pointer-events-auto absolute bottom-16 left-3 grid grid-cols-3 gap-0.5 rounded-2xl bg-card/75 p-1 shadow-lg backdrop-blur-md @3xl:bottom-3", className)} role="group" aria-label="Walk">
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
    <p role="status" className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-lg">
      {text}
    </p>
  );
}
