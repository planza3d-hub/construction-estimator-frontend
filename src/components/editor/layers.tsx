"use client";
// SVG layers. "World" layers are drawn inside a group carrying the
// world→screen matrix (Y flipped); text and handles are drawn in screen space
// so they are never mirrored and keep a constant size.
import * as React from "react";
import type { Column, FloorPlan, Opening, Point, Room, Underlay, Wall } from "@/lib/types";
import {
  add,
  columnPolygon,
  polygonArea,
  polygonCentroid,
  perp,
  scale,
  sub,
  wallDir,
  wallLength,
  wallSegmentPolygon,
  wallSolidIntervals,
  type ElementRef,
} from "@/lib/geometry";
import { formatIndian, m2ToSqft } from "@/lib/format";
import { toScreen, type View } from "./use-viewport";

const pts = (poly: Point[]): string => poly.map((p) => `${p.x},${p.y}`).join(" ");
const NS = { vectorEffect: "non-scaling-stroke" as const };

// ---------------------------------------------------------------- grid

const STEPS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100];

export function GridLayer({ view, width, height }: { view: View; width: number; height: number }) {
  if (width <= 0 || height <= 0) return null;
  const minor = STEPS.find((s) => s * view.scale >= 12) ?? 100;
  const major = STEPS.find((s) => s >= minor * 5 - 1e-9 && s * view.scale >= 60) ?? minor * 5;
  const x0 = -view.tx / view.scale;
  const x1 = (width - view.tx) / view.scale;
  const yTop = view.ty / view.scale;
  const yBottom = (view.ty - height) / view.scale;

  const lines: React.ReactNode[] = [];
  const labels: React.ReactNode[] = [];
  const isMajor = (v: number) => Math.abs(v / major - Math.round(v / major)) < 1e-4;
  const fmt = (v: number) => `${Number(v.toFixed(2))} m`;

  for (let i = Math.ceil(x0 / minor); i <= Math.floor(x1 / minor); i++) {
    const x = i * minor;
    const sx = x * view.scale + view.tx;
    const maj = isMajor(x);
    lines.push(
      <line key={`x${x.toFixed(3)}`} x1={sx} x2={sx} y1={0} y2={height} stroke={maj ? "var(--plan-grid-major)" : "var(--plan-grid)"} strokeWidth={1} />,
    );
    if (maj) {
      labels.push(
        <text key={`lx${x.toFixed(3)}`} x={sx + 3} y={12} className="fill-muted-foreground text-[10px] tabular">
          {fmt(x)}
        </text>,
      );
    }
  }
  for (let i = Math.ceil(yBottom / minor); i <= Math.floor(yTop / minor); i++) {
    const y = i * minor;
    const sy = -y * view.scale + view.ty;
    const maj = isMajor(y);
    lines.push(
      <line key={`y${y.toFixed(3)}`} x1={0} x2={width} y1={sy} y2={sy} stroke={maj ? "var(--plan-grid-major)" : "var(--plan-grid)"} strokeWidth={1} />,
    );
    if (maj) {
      labels.push(
        <text key={`ly${y.toFixed(3)}`} x={4} y={sy - 3} className="fill-muted-foreground text-[10px] tabular">
          {fmt(y)}
        </text>,
      );
    }
  }
  const o = toScreen(view, { x: 0, y: 0 });
  return (
    <g aria-hidden shapeRendering="crispEdges">
      {lines}
      <line x1={o.x} x2={o.x + 28} y1={o.y} y2={o.y} stroke="var(--danger)" strokeWidth={1.5} />
      <line x1={o.x} x2={o.x} y1={o.y} y2={o.y - 28} stroke="var(--success)" strokeWidth={1.5} />
      <g shapeRendering="auto">{labels}</g>
    </g>
  );
}

// ---------------------------------------------------------------- underlay

/**
 * Underlay image in screen space. `origin` is the world position of the
 * image's TOP-LEFT pixel; image rows run downwards (−Y in world).
 */
export function UnderlayLayer({
  view,
  underlay,
  url,
  natural,
}: {
  view: View;
  underlay: Underlay;
  url: string;
  natural: { width: number; height: number };
}) {
  const tl = toScreen(view, underlay.origin);
  const w = natural.width * underlay.metres_per_pixel * view.scale;
  const h = natural.height * underlay.metres_per_pixel * view.scale;
  return (
    <image
      href={url}
      x={tl.x}
      y={tl.y}
      width={w}
      height={h}
      opacity={underlay.opacity}
      preserveAspectRatio="none"
      style={{ imageRendering: view.scale * underlay.metres_per_pixel > 2 ? "pixelated" : "auto" }}
      aria-hidden
    />
  );
}

// ---------------------------------------------------------------- rooms

const ROOM_HUE: Record<string, number> = {
  bedroom: 250,
  master_bedroom: 250,
  living: 290,
  dining: 310,
  kitchen: 45,
  toilet: 195,
  bathroom: 195,
  wc: 195,
  balcony: 140,
  utility: 80,
  passage: 0,
  lobby: 0,
  staircase: 20,
  store: 100,
  pooja: 60,
};

export function roomFill(kind: string): string {
  const hue = ROOM_HUE[kind];
  return hue === undefined || hue === 0
    ? "color-mix(in oklch, var(--muted-foreground) 10%, transparent)"
    : `oklch(0.7 0.12 ${hue} / 0.16)`;
}

export function RoomsWorld({ rooms, selectedId, hoverId }: { rooms: Room[]; selectedId?: string; hoverId?: string }) {
  return (
    <g>
      {rooms.map((r) =>
        r.polygon.length >= 3 ? (
          <polygon
            key={r.id}
            points={pts(r.polygon)}
            fill={roomFill(r.kind)}
            stroke={r.id === selectedId ? "var(--pick)" : r.id === hoverId ? "var(--ring)" : "none"}
            strokeWidth={r.id === selectedId ? 2 : 1}
            strokeDasharray={r.id === selectedId ? undefined : "4 3"}
            {...NS}
          />
        ) : null,
      )}
    </g>
  );
}

/** Paper-coloured edge around text, readable over furniture. */
const HALO = { stroke: "var(--plan-bg)", strokeWidth: 4, strokeLinejoin: "round", paintOrder: "stroke" } as const;

export function RoomLabels({ rooms, view }: { rooms: Room[]; view: View }) {
  return (
    <g className="pointer-events-none select-none">
      {rooms.map((r) => {
        if (r.polygon.length < 3) return null;
        const area = polygonArea(r.polygon);
        // Hide labels for rooms smaller than ~70×40 px on screen.
        if (area * view.scale * view.scale < 2800) return null;
        const c = toScreen(view, polygonCentroid(r.polygon));
        // what fits between the walls: name on one line or two, both units or one
        const xs = r.polygon.map((p) => p.x);
        const room = (Math.max(...xs) - Math.min(...xs)) * view.scale - 4;
        const name = r.name || "Room";
        const wide = (t: string) => t.length * 6.1;
        const mid = name.indexOf(" ", Math.max(0, Math.floor(name.length / 2) - 3));
        const lines = wide(name) <= room || mid < 0 ? [name] : [name.slice(0, mid), name.slice(mid + 1)];
        if (lines.some((l) => wide(l) > room + 10)) return null;
        const both = `${formatIndian(area, 2)} m² · ${formatIndian(m2ToSqft(area), 0)} sqft`;
        const size = both.length * 5.3 <= room ? both : `${formatIndian(area, 1)} m²`;
        // small rooms have space for the name only; the size is in the properties
        const sized = area * view.scale * view.scale > 6000;
        return (
          <g key={r.id} transform={`translate(${c.x},${c.y - (lines.length - 1) * 6})`}>
            {lines.map((l, i) => (
              <text key={i} textAnchor="middle" y={-2 + i * 13} className="fill-foreground text-[11px] font-medium" {...HALO}>
                {l}
              </text>
            ))}
            {sized && (
              <text textAnchor="middle" y={12 + (lines.length - 1) * 13} className="fill-muted-foreground text-[10px] tabular" {...HALO}>
                {size}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------- walls

const WALL_FILL: Record<Wall["kind"], string> = {
  external: "var(--wall-external)",
  internal: "var(--wall-internal)",
  partition: "var(--wall-partition)",
};

export function WallsWorld({ walls, openings }: { walls: Wall[]; openings: Opening[] }) {
  return (
    <g>
      {walls.map((w) =>
        wallLength(w) > 1e-6
          ? wallSolidIntervals(w, openings, walls).map((iv, i) => (
              <polygon key={`${w.id}-${i}`} points={pts(wallSegmentPolygon(w, iv.from, iv.to))} fill={WALL_FILL[w.kind]} />
            ))
          : null,
      )}
    </g>
  );
}

export function WallHighlight({ wall, tone }: { wall: Wall; tone: "selected" | "hover" }) {
  return (
    <polygon
      points={pts(wallSegmentPolygon(wall, 0, wallLength(wall)))}
      fill={tone === "selected" ? "color-mix(in oklch, var(--pick) 30%, transparent)" : "none"}
      stroke={tone === "selected" ? "var(--pick)" : "var(--ring)"}
      strokeWidth={tone === "selected" ? 2 : 1.5}
      {...NS}
    />
  );
}

// ---------------------------------------------------------------- openings

function arcPoints(center: Point, from: Point, to: Point, steps = 14): Point[] {
  const r = Math.hypot(from.x - center.x, from.y - center.y);
  const a0 = Math.atan2(from.y - center.y, from.x - center.x);
  let a1 = Math.atan2(to.y - center.y, to.x - center.x);
  let delta = a1 - a0;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  a1 = a0 + delta;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + (delta * i) / steps;
    return { x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) };
  });
}

export function OpeningSymbol({ wall, opening, highlight }: { wall: Wall; opening: Opening; highlight?: "selected" | "hover" }) {
  const d = wallDir(wall);
  const n = perp(d);
  const t = wall.thickness;
  const c = add(wall.start, scale(d, opening.position));
  const half = opening.width / 2;
  const a = sub(c, scale(d, half));
  const b = add(c, scale(d, half));
  const off = (p: Point, k: number) => add(p, scale(n, k));
  const line = (p: Point, q: Point, key: string, extra?: React.SVGProps<SVGLineElement>) => (
    <line key={key} x1={p.x} y1={p.y} x2={q.x} y2={q.y} {...NS} {...extra} />
  );
  const jambs = [line(off(a, t / 2), off(a, -t / 2), "ja"), line(off(b, t / 2), off(b, -t / 2), "jb")];
  const stroke = highlight === "selected" ? "var(--pick)" : highlight === "hover" ? "var(--ring)" : "currentColor";
  const sw = highlight === "selected" ? 2 : 1.25;

  let body: React.ReactNode;
  switch (opening.kind) {
    case "door": {
      const leafEnd = off(a, opening.width);
      body = (
        <>
          {line(a, leafEnd, "leaf", { strokeWidth: sw + 0.5 })}
          <polyline points={pts(arcPoints(a, b, leafEnd))} fill="none" strokeDasharray="3 2" {...NS} />
        </>
      );
      break;
    }
    case "sliding_door": {
      const m1 = sub(c, scale(d, -opening.width * 0.05));
      const m2 = add(c, scale(d, -opening.width * 0.05));
      body = (
        <>
          {line(off(a, t / 6), off(m1, t / 6), "s1", { strokeWidth: sw + 0.75 })}
          {line(off(m2, -t / 6), off(b, -t / 6), "s2", { strokeWidth: sw + 0.75 })}
        </>
      );
      break;
    }
    case "window":
      body = (
        <>
          {line(off(a, t / 2), off(b, t / 2), "f1")}
          {line(off(a, t / 8), off(b, t / 8), "g1")}
          {line(off(a, -t / 8), off(b, -t / 8), "g2")}
          {line(off(a, -t / 2), off(b, -t / 2), "f2")}
        </>
      );
      break;
    case "ventilator":
      body = (
        <>
          {line(off(a, t / 2), off(b, t / 2), "f1")}
          {line(a, b, "g")}
          {line(off(a, -t / 2), off(b, -t / 2), "f2")}
        </>
      );
      break;
    default:
      body = line(a, b, "o", { strokeDasharray: "4 3" });
  }
  return (
    <g stroke={stroke} strokeWidth={sw} fill="none" className="text-foreground/80">
      {highlight && (
        <polygon
          points={pts([off(a, t / 2), off(b, t / 2), off(b, -t / 2), off(a, -t / 2)])}
          fill="color-mix(in oklch, var(--pick) 18%, transparent)"
          stroke="none"
        />
      )}
      {jambs}
      {body}
    </g>
  );
}

export function OpeningsWorld({
  plan,
  selectedId,
  hoverId,
}: {
  plan: Pick<FloorPlan, "walls" | "openings">;
  selectedId?: string;
  hoverId?: string;
}) {
  const walls = new Map(plan.walls.map((w) => [w.id, w]));
  return (
    <g>
      {plan.openings.map((o) => {
        const w = walls.get(o.wall_id);
        if (!w) return null;
        return (
          <OpeningSymbol
            key={o.id}
            wall={w}
            opening={o}
            highlight={o.id === selectedId ? "selected" : o.id === hoverId ? "hover" : undefined}
          />
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------- columns

export function ColumnsWorld({ columns, selectedId, hoverId }: { columns: Column[]; selectedId?: string; hoverId?: string }) {
  return (
    <g>
      {columns.map((c) => (
        <polygon
          key={c.id}
          points={pts(columnPolygon(c))}
          className="fill-foreground"
          stroke={c.id === selectedId ? "var(--pick)" : c.id === hoverId ? "var(--ring)" : "none"}
          strokeWidth={c.id === selectedId ? 3 : 2}
          {...NS}
        />
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- helpers

export function sameRef(a: ElementRef | null, b: ElementRef | null): boolean {
  return !!a && !!b && a.kind === b.kind && a.id === b.id;
}
