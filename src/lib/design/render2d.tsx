// Draws library items (and their prims) as SVG, for the canvas, the library
// thumbnails and exports. Prims are in item-local metres with Y up.
import * as React from "react";
import type { PlacedObject } from "@/lib/types";
import { catalogItem, type CatalogItem } from "./catalog";
import type { Prim, Tone } from "./shapes";

export const TONE: Record<Exclude<Tone, "none" | "body">, string> = {
  paper: "#ffffff",
  wood: "#e8d6bd",
  fabric: "#dde3ec",
  fabric2: "#c7d0dc",
  metal: "#d3d8de",
  glass: "#cfe7f2",
  water: "#a9d8ef",
  grass: "#d3eabf",
  leaf: "#9ccc86",
  leaf2: "#b8dda3",
  soil: "#dcc6a6",
  stone: "#e5e1d9",
  paving: "#ebe5d9",
  ceramic: "#f6f8fa",
  dark: "#3a3d42",
  accent: "#f0a45d",
};

export const INK = "#2d3035";

/** Mix a hex colour with white (k = share of white). */
export function tint(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - k) + 255 * k);
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function toneColor(t: Tone | undefined, body: string | undefined): string {
  if (!t || t === "none") return "none";
  if (t === "body") return body ?? "#9aa3ad";
  if (t === "fabric" && body) return tint(body, 0.35);
  if (t === "fabric2" && body) return tint(body, 0.1);
  return TONE[t];
}

export function objectPrims(obj: Pick<PlacedObject, "item" | "width" | "depth">): Prim[] {
  const item = catalogItem(obj.item);
  return item ? item.symbol(obj.width, obj.depth) : fallbackPrims(obj.width, obj.depth);
}

function fallbackPrims(w: number, d: number): Prim[] {
  return [
    { t: "rect", x: 0, y: 0, w, h: d, fill: "paper", stroke: "line" },
    { t: "poly", pts: [-w / 2, -d / 2, w / 2, d / 2], closed: false, fill: "none", stroke: "thin" },
    { t: "poly", pts: [-w / 2, d / 2, w / 2, -d / 2], closed: false, fill: "none", stroke: "thin" },
  ];
}

export function objectBody(obj: Pick<PlacedObject, "item" | "color">, item?: CatalogItem): string | undefined {
  return obj.color ?? item?.color ?? catalogItem(obj.item)?.color;
}

/** SVG transform placing an object (in a Y-up world group). */
export function objectTransform(o: Pick<PlacedObject, "x" | "y" | "rotation" | "mirrored">): string {
  return `translate(${o.x} ${o.y}) rotate(${o.rotation})${o.mirrored ? " scale(-1 1)" : ""}`;
}

interface PrimsProps {
  prims: Prim[];
  body?: string;
  ink?: string;
  /** Stroke widths in screen px (non-scaling). */
  lineW?: number;
  thinW?: number;
}

export function Prims({ prims, body, ink = INK, lineW = 1.1, thinW = 0.6 }: PrimsProps) {
  return (
    <>
      {prims.map((p, i) => {
        const fill = toneColor(p.fill, body);
        const stroke = p.stroke === "none" ? "none" : ink;
        const sw = p.stroke === "thin" || (p.t === "poly" && !p.closed && p.stroke !== "line") ? thinW : lineW;
        const common = {
          fill,
          stroke,
          strokeWidth: sw,
          strokeDasharray: p.dash ? "4 3" : undefined,
          vectorEffect: "non-scaling-stroke" as const,
          strokeLinejoin: "round" as const,
          strokeLinecap: "round" as const,
        };
        switch (p.t) {
          case "rect":
            return <rect key={i} x={p.x - p.w / 2} y={p.y - p.h / 2} width={p.w} height={p.h} rx={p.r} {...common} />;
          case "circle":
            return <circle key={i} cx={p.x} cy={p.y} r={p.r} {...common} />;
          case "poly": {
            const pts: string[] = [];
            for (let k = 0; k + 1 < p.pts.length; k += 2) pts.push(`${p.pts[k]},${p.pts[k + 1]}`);
            return p.closed ? <polygon key={i} points={pts.join(" ")} {...common} /> : <polyline key={i} points={pts.join(" ")} {...common} fill="none" />;
          }
        }
      })}
    </>
  );
}

/** Library thumbnail: the item at its default size, fitted in a square. */
export function ItemThumb({ item, size = 56, ink }: { item: CatalogItem; size?: number; ink?: string }) {
  const prims = React.useMemo(() => item.symbol(item.w, item.d), [item]);
  const pad = Math.max(item.w, item.d) * 0.08;
  const w = item.w + pad * 2;
  const d = item.d + pad * 2;
  const s = Math.max(w, d);
  return (
    <svg width={size} height={size} viewBox={`${-s / 2} ${-s / 2} ${s} ${s}`} aria-hidden>
      <g transform="scale(1 -1)">
        <Prims prims={prims} body={item.color} ink={ink} lineW={1} thinW={0.5} />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- geometry helpers

export interface Corners {
  pts: { x: number; y: number }[];
}

/** World corners of an object's footprint (anticlockwise). */
export function objectCorners(o: Pick<PlacedObject, "x" | "y" | "rotation" | "width" | "depth">): { x: number; y: number }[] {
  const a = (o.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const lx = (sx * o.width) / 2;
    const ly = (sy * o.depth) / 2;
    return { x: o.x + lx * c - ly * s, y: o.y + lx * s + ly * c };
  });
}

/** Object-local coordinates of a world point. */
export function toLocal(o: Pick<PlacedObject, "x" | "y" | "rotation">, p: { x: number; y: number }): { x: number; y: number } {
  const a = (-o.rotation * Math.PI) / 180;
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

export function hitObject(objects: PlacedObject[], p: { x: number; y: number }, tol: number): PlacedObject | null {
  // Topmost first; small items win over large ones they sit on (rugs, lawns).
  let best: PlacedObject | null = null;
  let bestArea = Infinity;
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    const l = toLocal(o, p);
    if (Math.abs(l.x) <= o.width / 2 + tol && Math.abs(l.y) <= o.depth / 2 + tol) {
      const area = o.width * o.depth;
      if (area < bestArea) {
        best = o;
        bestArea = area;
      }
    }
  }
  return best;
}
