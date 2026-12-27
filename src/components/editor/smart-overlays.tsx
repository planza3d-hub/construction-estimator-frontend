"use client";
// Screen-space overlays: smart guides, box selection, multi-selection
// highlight, wall-length labels and the rectangle-room preview.
import * as React from "react";
import type { FloorPlan, Point, Wall } from "@/lib/types";
import { columnPolygon, wallLength, wallSegmentPolygon, type ElementRef, type SnapResult } from "@/lib/geometry";
import { objectCorners } from "@/lib/design/render2d";
import { groupBBox } from "@/lib/design/selection";
import { formatLength, type LengthUnit } from "@/lib/design/units";
import { toScreen, type View } from "./use-viewport";

export const GUIDE_COLOR: Record<string, string> = {
  parallel: "#e040fb",
  perpendicular: "#f59e0b",
  horizontal: "#f43f5e",
  vertical: "#22c55e",
  align: "#38bdf8",
  extension: "#38bdf8",
};

function Badge({ at, text, color, dy = -16 }: { at: Point; text: string; color: string; dy?: number }) {
  const w = text.length * 6.4 + 12;
  return (
    <g transform={`translate(${at.x},${at.y + dy})`} className="pointer-events-none">
      <rect x={-w / 2} y={-9} width={w} height={17} rx={8.5} fill={color} />
      <text textAnchor="middle" y={3.5} fill="#fff" fontSize={10.5} fontWeight={600}>
        {text}
      </text>
    </g>
  );
}

/** Extend segment ab on both sides by `px` screen pixels. */
function extended(a: Point, b: Point, before: number, after: number): [Point, Point] {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  return [
    { x: a.x - ux * before, y: a.y - uy * before },
    { x: b.x + ux * after, y: b.y + uy * after },
  ];
}

export function SnapGuides({ view, snap, cursor }: { view: View; snap: SnapResult | null; cursor: Point | null }) {
  if (!snap || !cursor) return null;
  const c = toScreen(view, snap.point);
  const markColor = snap.guides?.[0] ? GUIDE_COLOR[snap.guides[0].kind] : "var(--success)";
  return (
    <g className="pointer-events-none">
      {snap.guides?.map((g, i) => {
        const a = toScreen(view, g.a);
        const b = toScreen(view, g.b);
        const [p, q] = g.kind === "align" ? extended(a, b, 0, 24) : extended(a, b, 40, 60);
        return (
          <line
            key={i}
            x1={p.x}
            y1={p.y}
            x2={q.x}
            y2={q.y}
            stroke={GUIDE_COLOR[g.kind]}
            strokeWidth={g.kind === "align" ? 1 : 1.25}
            strokeDasharray={g.kind === "align" ? "2 4" : "7 5"}
          />
        );
      })}
      {snap.refs?.map((r, i) => {
        const a = toScreen(view, r.wall.start);
        const b = toScreen(view, r.wall.end);
        const color = GUIDE_COLOR[r.mark];
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={5} strokeOpacity={0.45} strokeLinecap="round" />
            <Badge at={m} text={r.mark === "parallel" ? "∥" : "⊥"} color={color} dy={0} />
          </g>
        );
      })}
      {snap.anchor && snap.refs?.length ? (
        <Badge
          at={{ x: (toScreen(view, snap.anchor).x + c.x) / 2, y: (toScreen(view, snap.anchor).y + c.y) / 2 }}
          text={snap.refs[0].mark === "parallel" ? "∥" : "⊥"}
          color={GUIDE_COLOR[snap.refs[0].mark]}
          dy={14}
        />
      ) : null}
      {snap.kind === "endpoint" && <rect x={c.x - 6} y={c.y - 6} width={12} height={12} fill="none" stroke="var(--success)" strokeWidth={1.75} />}
      {snap.kind === "midpoint" && <path d={`M${c.x} ${c.y - 7} L${c.x + 7} ${c.y + 5} L${c.x - 7} ${c.y + 5} Z`} fill="none" stroke="#38bdf8" strokeWidth={1.75} />}
      {(snap.kind === "wall" || snap.kind === "intersection") && (
        <g stroke="#f59e0b" strokeWidth={1.75}>
          <line x1={c.x - 5} y1={c.y - 5} x2={c.x + 5} y2={c.y + 5} />
          <line x1={c.x - 5} y1={c.y + 5} x2={c.x + 5} y2={c.y - 5} />
        </g>
      )}
      {snap.label && <Badge at={{ x: c.x + 14 + snap.label.length * 3.2, y: c.y + 20 }} text={snap.label} color={snap.kind === "endpoint" ? "#16a34a" : markColor} dy={0} />}
    </g>
  );
}

export function MarqueeBox({ a, b }: { a: Point; b: Point }) {
  const crossing = b.x < a.x;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return (
    <rect
      x={x}
      y={y}
      width={Math.abs(b.x - a.x)}
      height={Math.abs(b.y - a.y)}
      fill={crossing ? "rgba(34,197,94,0.08)" : "color-mix(in oklch, var(--pick) 10%, transparent)"}
      stroke={crossing ? "#22c55e" : "var(--pick)"}
      strokeWidth={1}
      strokeDasharray={crossing ? "5 4" : undefined}
      className="pointer-events-none"
    />
  );
}

/** Highlight every member of a multi-selection and its bounding box. */
export function GroupHighlight({ plan, view, refs }: { plan: FloorPlan; view: View; refs: ElementRef[] }) {
  if (refs.length < 2) return null;
  const pts = (ps: Point[]) => ps.map((p) => toScreen(view, p)).map((p) => `${p.x},${p.y}`).join(" ");
  const stroke = "var(--pick)";
  const b = groupBBox(plan, refs);
  const items = refs.map((r, i) => {
    switch (r.kind) {
      case "wall": {
        const w = plan.walls.find((x) => x.id === r.id);
        return w ? <polygon key={i} points={pts(wallSegmentPolygon(w, 0, wallLength(w)))} fill="color-mix(in oklch, var(--pick) 30%, transparent)" stroke={stroke} strokeWidth={1.5} /> : null;
      }
      case "room": {
        const rm = plan.rooms.find((x) => x.id === r.id);
        return rm ? <polygon key={i} points={pts(rm.polygon)} fill="color-mix(in oklch, var(--pick) 10%, transparent)" stroke="none" /> : null;
      }
      case "column": {
        const c = plan.columns.find((x) => x.id === r.id);
        return c ? <polygon key={i} points={pts(columnPolygon(c))} fill="none" stroke={stroke} strokeWidth={1.5} /> : null;
      }
      case "object": {
        const o = plan.objects?.find((x) => x.id === r.id);
        return o ? <polygon key={i} points={pts(objectCorners(o))} fill="color-mix(in oklch, var(--pick) 12%, transparent)" stroke={stroke} strokeWidth={1.25} strokeDasharray="4 3" /> : null;
      }
      case "annotation": {
        const a = plan.annotations?.find((x) => x.id === r.id);
        if (!a) return null;
        const p = toScreen(view, a.a);
        const q = a.b ? toScreen(view, a.b) : p;
        return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={stroke} strokeWidth={3} strokeOpacity={0.6} strokeLinecap="round" />;
      }
      default:
        return null;
    }
  });
  let box: React.ReactNode = null;
  if (b) {
    const p = toScreen(view, { x: b.minX, y: b.maxY });
    const q = toScreen(view, { x: b.maxX, y: b.minY });
    box = <rect x={p.x - 8} y={p.y - 8} width={q.x - p.x + 16} height={q.y - p.y + 16} fill="none" stroke={stroke} strokeWidth={1} strokeDasharray="6 4" rx={4} />;
  }
  return (
    <g className="pointer-events-none">
      {items}
      {box}
    </g>
  );
}

/** Length of every wall written along it (toggle "Lengths"). */
export function WallLengths({ walls, view, unit }: { walls: Wall[]; view: View; unit: LengthUnit }) {
  return (
    <g className="pointer-events-none">
      {walls.map((w) => {
        const a = toScreen(view, w.start);
        const b = toScreen(view, w.end);
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        // zoomed out, the inner lengths would only cover the room names
        if (L < 46 || (view.scale < 26 && w.kind !== "external")) return null;
        let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        if (ang > 90) ang -= 180;
        if (ang < -90) ang += 180;
        const off = (w.thickness * view.scale) / 2 + 9;
        const nx = -(b.y - a.y) / L;
        const ny = (b.x - a.x) / L;
        const m = { x: (a.x + b.x) / 2 + nx * off, y: (a.y + b.y) / 2 + ny * off };
        return (
          <text
            key={w.id}
            transform={`translate(${m.x},${m.y}) rotate(${ang})`}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={10.5}
            fontWeight={600}
            className="tabular"
            fill="var(--muted-foreground)"
            stroke="var(--plan-bg)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {formatLength(wallLength(w), unit)}
          </text>
        );
      })}
    </g>
  );
}

/** Live label while drawing: length, angle and any typed value. */
export function DraftInfo({ view, from, to, typed, unit }: { view: View; from: Point; to: Point; typed: string; unit: LengthUnit }) {
  const a = toScreen(view, from);
  const b = toScreen(view, to);
  const L = Math.hypot(to.x - from.x, to.y - from.y);
  let deg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  const text = typed ? `${typed}▍ ${unit === "ft" ? "ft" : "m"} ↵` : `${formatLength(L, unit)}  ·  ${Math.round(deg * 10) / 10}°`;
  const w = text.length * 6.6 + 16;
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 16 };
  return (
    <g transform={`translate(${m.x},${m.y})`} className="pointer-events-none">
      <rect x={-w / 2} y={-10} width={w} height={20} rx={6} fill={typed ? "#f59e0b" : "var(--pick)"} />
      <text textAnchor="middle" y={4} fontSize={11} fontWeight={600} fill="#fff">
        {text}
      </text>
    </g>
  );
}

/** Preview of a rectangle room while placing its second corner. */
export function RectPreview({ view, a, b, thickness, typed, unit }: { view: View; a: Point; b: Point; thickness: number; typed: string; unit: LengthUnit }) {
  const p = toScreen(view, a);
  const q = toScreen(view, b);
  const t = Math.max(2, thickness * view.scale);
  const x = Math.min(p.x, q.x);
  const y = Math.min(p.y, q.y);
  const w = Math.abs(q.x - p.x);
  const h = Math.abs(q.y - p.y);
  const W = Math.abs(b.x - a.x);
  const H = Math.abs(b.y - a.y);
  const label = typed ? `${typed}▍ ↵` : `${formatLength(W, unit)} × ${formatLength(H, unit)}  ·  ${(W * H).toFixed(2)} m²`;
  const lw = label.length * 6.6 + 16;
  return (
    <g className="pointer-events-none">
      <rect x={x} y={y} width={w} height={h} fill="color-mix(in oklch, var(--pick) 8%, transparent)" stroke="var(--pick)" strokeWidth={t} strokeOpacity={0.45} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="var(--pick)" strokeWidth={1} strokeDasharray="5 4" />
      <g transform={`translate(${x + w / 2},${y + h / 2})`}>
        <rect x={-lw / 2} y={-10} width={lw} height={20} rx={6} fill={typed ? "#f59e0b" : "var(--pick)"} />
        <text textAnchor="middle" y={4} fontSize={11} fontWeight={600} fill="#fff">
          {label}
        </text>
      </g>
    </g>
  );
}

/** Width and depth of the selected library item, drawn along its edges (live while resizing). */
export function ObjectDims({ view, obj, unit }: { view: View; obj: import("@/lib/types").PlacedObject; unit: LengthUnit }) {
  const c = objectCorners(obj).map((p) => toScreen(view, p));
  const centre = toScreen(view, { x: obj.x, y: obj.y });
  const edge = (a: Point, b: Point, value: number, key: string) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 24) return null;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // push the label away from the item's centre
    const ox = m.x - centre.x;
    const oy = m.y - centre.y;
    const ol = Math.hypot(ox, oy) || 1;
    const at = { x: m.x + (ox / ol) * 16, y: m.y + (oy / ol) * 16 };
    let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    const text = formatLength(value, unit);
    const w = text.length * 6.2 + 10;
    return (
      <g key={key} transform={`translate(${at.x},${at.y}) rotate(${ang})`}>
        <rect x={-w / 2} y={-8.5} width={w} height={17} rx={4} fill="var(--card)" stroke="var(--pick)" strokeWidth={1} />
        <text textAnchor="middle" y={4} fontSize={10.5} fontWeight={600} fill="var(--pick)">
          {text}
        </text>
      </g>
    );
  };
  return (
    <g className="pointer-events-none">
      {edge(c[0], c[1], obj.width, "w")}
      {edge(c[1], c[2], obj.depth, "d")}
    </g>
  );
}
