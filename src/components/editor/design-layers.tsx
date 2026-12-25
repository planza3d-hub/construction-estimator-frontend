"use client";
// Canvas layers for library objects and drafting annotations.
import * as React from "react";
import type { Annotation, PlacedObject, Point } from "@/lib/types";
import { catalogItem, type CatalogItem } from "@/lib/design/catalog";
import { objectBody, objectCorners, objectPrims, objectTransform, Prims } from "@/lib/design/render2d";
import { formatLength } from "@/lib/design/units";
import { toScreen, type View } from "./use-viewport";

const INK = "var(--plan-ink)";

/** Objects that lie flat on the ground draw first so furniture/cars sit on top. */
const FLAT = new Set(["lawn", "driveway", "parking-bay", "footpath", "rug", "pool", "sump", "septic", "flower-bed"]);

export function sortObjects(objects: PlacedObject[]): PlacedObject[] {
  return [...objects].sort((a, b) => Number(!FLAT.has(a.item)) - Number(!FLAT.has(b.item)));
}

export function ObjectsWorld({ objects, selectedId, hoverId }: { objects: PlacedObject[]; selectedId?: string; hoverId?: string }) {
  const sorted = React.useMemo(() => sortObjects(objects), [objects]);
  return (
    <g style={{ opacity: "var(--plan-object-opacity)" }}>
      {sorted.map((o) => (
        <ObjectGlyph key={o.id} obj={o} highlight={o.id === selectedId ? "selected" : o.id === hoverId ? "hover" : undefined} />
      ))}
    </g>
  );
}

const ObjectGlyph = React.memo(function ObjectGlyph({ obj, highlight }: { obj: PlacedObject; highlight?: "selected" | "hover" }) {
  const prims = React.useMemo(() => objectPrims(obj), [obj]);
  return (
    <g transform={objectTransform(obj)}>
      <Prims prims={prims} body={objectBody(obj)} ink={INK} />
      {highlight && (
        <rect
          x={-obj.width / 2}
          y={-obj.depth / 2}
          width={obj.width}
          height={obj.depth}
          fill={highlight === "selected" ? "color-mix(in oklch, var(--primary) 10%, transparent)" : "none"}
          stroke={highlight === "selected" ? "var(--primary)" : "var(--ring)"}
          strokeWidth={highlight === "selected" ? 1.5 : 1}
          strokeDasharray={highlight === "selected" ? undefined : "4 3"}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
});

/** Semi-transparent preview of the item about to be placed. */
export function ObjectGhost({ item, at, rotation }: { item: CatalogItem; at: Point; rotation: number }) {
  const prims = React.useMemo(() => item.symbol(item.w, item.d), [item]);
  return (
    <g transform={objectTransform({ x: at.x, y: at.y, rotation, mirrored: false })} opacity={0.6} className="pointer-events-none">
      <Prims prims={prims} body={item.color} ink="var(--primary)" />
      <rect x={-item.w / 2} y={-item.d / 2} width={item.w} height={item.d} fill="none" stroke="var(--primary)" strokeDasharray="4 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

// ---------------------------------------------------------------- handles

export const ROTATE_HANDLE_PX = 26;

/** Screen positions of the resize corners and the rotate knob of an object. */
export function objectHandles(view: View, o: PlacedObject): { corners: { p: Point; sx: number; sy: number }[]; rotate: Point; top: Point } {
  const cs = objectCorners(o).map((p) => toScreen(view, p));
  const signs = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const a = (o.rotation * Math.PI) / 180;
  // knob beyond the item's back edge (local +Y)
  const topWorld = { x: o.x - Math.sin(a) * (o.depth / 2), y: o.y + Math.cos(a) * (o.depth / 2) };
  const top = toScreen(view, topWorld);
  const dir = { x: -Math.sin(a), y: -Math.cos(a) }; // screen Y is flipped
  const rotate = { x: top.x + dir.x * ROTATE_HANDLE_PX, y: top.y + dir.y * ROTATE_HANDLE_PX };
  return { corners: cs.map((p, i) => ({ p, sx: signs[i][0], sy: signs[i][1] })), rotate, top };
}

export function ObjectHandles({ view, obj }: { view: View; obj: PlacedObject }) {
  const h = objectHandles(view, obj);
  const stretch = catalogItem(obj.item)?.stretch;
  return (
    <g>
      <line x1={h.top.x} y1={h.top.y} x2={h.rotate.x} y2={h.rotate.y} stroke="var(--primary)" strokeWidth={1.25} />
      <circle cx={h.rotate.x} cy={h.rotate.y} r={6} fill="var(--card)" stroke="var(--primary)" strokeWidth={2} className="cursor-grab">
        <title>Drag to rotate (Shift = free)</title>
      </circle>
      {h.corners.map((c, i) => (
        <rect
          key={i}
          x={c.p.x - 4.5}
          y={c.p.y - 4.5}
          width={9}
          height={9}
          rx={2}
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth={2}
          className={stretch ? "cursor-ew-resize" : "cursor-nwse-resize"}
        />
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- annotations

function dimGeometry(a: Point, b: Point, offset: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  const n = { x: -dy / L, y: dx / L };
  const pa = { x: a.x + n.x * offset, y: a.y + n.y * offset };
  const pb = { x: b.x + n.x * offset, y: b.y + n.y * offset };
  return { pa, pb, n, length: Math.hypot(dx, dy) };
}

export function DimensionSvg({
  view,
  a,
  b,
  offset = 0,
  text,
  color = INK,
  highlight,
}: {
  view: View;
  a: Point;
  b: Point;
  offset?: number;
  text?: string | null;
  color?: string;
  highlight?: "selected" | "hover";
}) {
  const g = dimGeometry(a, b, offset);
  const A = toScreen(view, a);
  const B = toScreen(view, b);
  const PA = toScreen(view, g.pa);
  const PB = toScreen(view, g.pb);
  const ang = (Math.atan2(PB.y - PA.y, PB.x - PA.x) * 180) / Math.PI;
  const readable = ang > 90 || ang < -90 ? ang + 180 : ang;
  const mid = { x: (PA.x + PB.x) / 2, y: (PA.y + PB.y) / 2 };
  const label = text?.trim() || formatLength(g.length);
  const stroke = highlight === "selected" ? "var(--primary)" : highlight === "hover" ? "var(--ring)" : color;
  const tick = (p: Point) => {
    const t = ((ang + 45) * Math.PI) / 180;
    return <line x1={p.x - Math.cos(t) * 5} y1={p.y - Math.sin(t) * 5} x2={p.x + Math.cos(t) * 5} y2={p.y + Math.sin(t) * 5} strokeWidth={1.6} />;
  };
  return (
    <g stroke={stroke} fill="none" strokeWidth={1}>
      {offset !== 0 && (
        <>
          <line x1={A.x} y1={A.y} x2={PA.x} y2={PA.y} strokeDasharray="2 2" />
          <line x1={B.x} y1={B.y} x2={PB.x} y2={PB.y} strokeDasharray="2 2" />
        </>
      )}
      <line x1={PA.x} y1={PA.y} x2={PB.x} y2={PB.y} />
      {tick(PA)}
      {tick(PB)}
      <g transform={`translate(${mid.x},${mid.y}) rotate(${readable})`}>
        <text y={-4} textAnchor="middle" stroke="var(--plan-bg)" strokeWidth={3} paintOrder="stroke" fill={stroke} className="text-[11px] font-medium tabular">
          {label}
        </text>
      </g>
    </g>
  );
}

export function AnnotationsLayer({ annotations, view, selectedId, hoverId }: { annotations: Annotation[]; view: View; selectedId?: string; hoverId?: string }) {
  return (
    <g className="select-none">
      {annotations.map((an) => {
        const hl = an.id === selectedId ? "selected" : an.id === hoverId ? "hover" : undefined;
        if (an.kind === "dimension" && an.b) {
          return <DimensionSvg key={an.id} view={view} a={an.a} b={an.b} offset={an.offset ?? 0} text={an.text} highlight={hl} />;
        }
        const p = toScreen(view, an.a);
        const size = Math.max(9, Math.min(64, (an.size ?? 0.3) * view.scale));
        return (
          <g key={an.id}>
            {hl && <rect x={p.x - 3} y={p.y - size - 1} width={Math.max(20, textWidth(an.text ?? "", size)) + 6} height={size + 6} rx={3} fill="none" stroke={hl === "selected" ? "var(--primary)" : "var(--ring)"} strokeDasharray={hl === "hover" ? "3 2" : undefined} />}
            <text x={p.x} y={p.y} fill="var(--foreground)" style={{ fontSize: size }} className="font-medium">
              {an.text || "Text"}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function textWidth(s: string, size: number): number {
  return Math.max(1, s.length) * size * 0.56;
}

/** Hit test for annotations in screen space. */
export function hitAnnotation(annotations: Annotation[], view: View, s: Point, tolPx = 6): Annotation | null {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const an = annotations[i];
    if (an.kind === "dimension" && an.b) {
      const g = dimGeometry(an.a, an.b, an.offset ?? 0);
      const A = toScreen(view, g.pa);
      const B = toScreen(view, g.pb);
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((s.x - A.x) * dx + (s.y - A.y) * dy) / l2));
      const d = Math.hypot(s.x - (A.x + dx * t), s.y - (A.y + dy * t));
      if (d <= tolPx + 6) return an;
    } else if (an.kind === "text") {
      const p = toScreen(view, an.a);
      const size = Math.max(9, Math.min(64, (an.size ?? 0.3) * view.scale));
      const w = Math.max(20, textWidth(an.text ?? "", size));
      if (s.x >= p.x - 3 && s.x <= p.x + w + 3 && s.y >= p.y - size - 2 && s.y <= p.y + 4) return an;
    }
  }
  return null;
}
