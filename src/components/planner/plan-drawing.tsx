"use client";
import * as React from "react";
import type { FloorPlan, Point, Room } from "@/lib/types";
import { DIR_COLOR, DIR_WORD, dirAt, northFor, type Dir } from "@/lib/compass";
import { add, pointInPolygon, polygonArea, scale, sub, wallDir, wallLength, wallSegmentPolygon, wallSolidIntervals } from "@/lib/geometry";
import { m2ToSqft } from "@/lib/format";
import { sampleFurniture } from "@/lib/design/auto-furnish";
import { openingLines } from "@/lib/design/export";
import { objectBody, objectPrims, objectTransform, Prims } from "@/lib/design/render2d";
import { feetInches } from "@/lib/design/units";
import { CompassFace } from "@/components/common/compass";
import { areaText, sideDir, SIDES, short, type Setbacks, type Side, type Unit } from "@/lib/planner";

// Drawings are ink on paper in light and dark mode alike.
const INK = "#24282d";
const TINT: Record<string, string> = {
  living: "#fdf3d6", dining: "#fbe9d2", kitchen: "#fbdccb", bedroom: "#dfe8f7", toilet: "#d5eef0", pooja: "#fbe3ea", staircase: "#ece8e1",
  passage: "#f5f3ee", balcony: "#e3f0d8", utility: "#e9eadb", store: "#e9e4da", study: "#e4e0f4", parking: "#e8eaec", hall: "#fdf3d6", lobby: "#f5f3ee",
};
const FLAT = new Set(["driveway", "lawn", "footpath"]);

export interface Plot {
  width: number;
  depth: number;
  facing: Dir;
}

const pts = (l: Point[]) => l.map((p) => `${p.x},${p.y}`).join(" ");

/** Ground, road, the names of the four sides and the compass. Y points up inside. */
function Frame({ plot, unit, children, over }: { plot: Plot; unit: Unit; children: React.ReactNode; over?: React.ReactNode }) {
  const { width: w, depth: d, facing } = plot;
  const k = Math.max(w * 1.15, d) / 12;
  const side = 2.1 * k;
  const top = 2.1 * k;
  const road = 1.75 * k;
  const bottom = road + 1.9 * k;
  const name = (s: Side) => DIR_WORD[sideDir(facing, s)].toUpperCase();
  const label = (s: Side, x: number, y: number, rotate = 0, extra = "") => (
    <text
      x={0}
      y={0}
      transform={`translate(${x} ${y}) rotate(${rotate})`}
      fontSize={0.5 * k}
      fontWeight={700}
      letterSpacing={0.07 * k}
      textAnchor="middle"
      dominantBaseline="central"
      fill={DIR_COLOR[sideDir(facing, s)]}
    >
      {name(s)}
      {extra && (
        <tspan fill="#6a7178" fontWeight={500}>
          {" "}
          · {extra}
        </tspan>
      )}
    </text>
  );
  const dim = (m: number) => `${short(m, unit)} ${unit}`;
  return (
    <svg viewBox={`${-side} ${-d - top} ${w + 2 * side} ${d + top + bottom}`} className="block size-full select-none" fontFamily="inherit">
      <rect x={-side} y={0.35 * k} width={w + 2 * side} height={road} fill="#5f656c" />
      <line x1={-side} x2={w + side} y1={0.35 * k + road / 2} y2={0.35 * k + road / 2} stroke="#fff" strokeOpacity={0.85} strokeWidth={0.07 * k} strokeDasharray={`${0.8 * k} ${0.6 * k}`} />
      <text x={0.1 * k} y={0.35 * k + road * 0.27} fontSize={0.4 * k} fill="#fff" fillOpacity={0.9} letterSpacing={0.12 * k} dominantBaseline="central">
        ROAD
      </text>
      <rect x={0} y={-d} width={w} height={d} fill="#eaf2df" stroke="#8aa76a" strokeWidth={0.06 * k} />
      <g transform="scale(1 -1)">{children}</g>
      {over}
      {label("back", w / 2, -d - 1.45 * k)}
      {label("front", w / 2, 0.35 * k + road + 0.8 * k, 0, "front")}
      {label("left", -1.5 * k, -d / 2, -90)}
      {label("right", w + 1.5 * k, -d / 2, 90)}
      {/* sizes of the plot */}
      <g stroke="#7b828a" strokeWidth={0.035 * k} fill="#4a5057" fontSize={0.42 * k}>
        <line x1={0} x2={w} y1={-d - 0.5 * k} y2={-d - 0.5 * k} />
        <line x1={0} x2={0} y1={-d - 0.25 * k} y2={-d - 0.75 * k} />
        <line x1={w} x2={w} y1={-d - 0.25 * k} y2={-d - 0.75 * k} />
        <line x1={-0.5 * k} x2={-0.5 * k} y1={-d} y2={0} />
        <line x1={-0.25 * k} x2={-0.75 * k} y1={-d} y2={-d} />
        <line x1={-0.25 * k} x2={-0.75 * k} y1={0} y2={0} />
        <text stroke="none" x={w / 2} y={-d - 0.82 * k} textAnchor="middle" fontWeight={600}>
          {dim(w)}
        </text>
        <text stroke="none" transform={`translate(${-0.82 * k} ${-d / 2}) rotate(-90)`} textAnchor="middle" fontWeight={600}>
          {dim(d)}
        </text>
      </g>
      <g transform={`translate(${w + side - 1.02 * k} ${-d - top + 1.02 * k}) scale(${(0.95 * k) / 50})`}>
        <circle r="50" fill="#fff" stroke="#cfd4d8" strokeWidth="2" />
        <g style={{ "--card": "#fff", "--foreground": INK } as React.CSSProperties}>
          <CompassFace north={northFor(facing)} ink={INK} />
        </g>
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- the empty plot

export function SiteSketch({ plot, setbacks, unit, floors, home = null }: { plot: Plot; setbacks: Setbacks; unit: Unit; floors: number; home?: number | null }) {
  const { width: w, depth: d } = plot;
  const k = Math.max(w * 1.15, d) / 12;
  const bw = w - setbacks.left - setbacks.right;
  const bd = d - setbacks.front - setbacks.back;
  const mid = { x: setbacks.left + bw / 2, y: setbacks.front + bd / 2 };
  const gap: Record<Side, [number, number]> = {
    front: [mid.x, setbacks.front / 2],
    back: [mid.x, d - setbacks.back / 2],
    left: [setbacks.left / 2, mid.y],
    right: [w - setbacks.right / 2, mid.y],
  };
  const fits = bw > 2 && bd > 2;
  // the house in the middle of the ground it may use, as large as one floor will be
  const share = home && fits ? Math.sqrt(Math.min(1, home / floors / (bw * bd))) : 0;
  const [hw, hd] = [bw * share, bd * share];
  const title = home ? `${areaText(home, unit)} home` : `${short(bw, unit)} × ${short(bd, unit)} ${unit}`;
  const under = home ? (floors > 1 ? `about ${areaText(home / floors, unit)} on each floor` : "on one floor") : `space for the house${floors > 1 ? `, ${floors} floors` : ""}`;
  // on a narrow plot the words run along the house, and never past its walls
  const turned = bw < 6 * k && bd > bw;
  const room = (turned ? bd : bw) * 0.92;
  const size = (text: string, most: number) => Math.min(most * k, room / (text.length * 0.56));
  return (
    <Frame
      plot={plot}
      unit={unit}
      over={
        <g textAnchor="middle" fill={INK}>
          {fits && (
            <g transform={`translate(${mid.x} ${-mid.y}) rotate(${turned ? -90 : 0})`}>
              <text y={-0.25 * k} fontSize={size(title, 0.62)} fontWeight={700} dominantBaseline="central">
                {title}
              </text>
              <text y={0.5 * k} fontSize={size(under, 0.4)} fill="#5d646b" dominantBaseline="central">
                {under}
              </text>
            </g>
          )}
          {SIDES.filter((s) => setbacks[s] > 0.3).map((s) => (
            <text
              key={s}
              transform={`translate(${gap[s][0]} ${-gap[s][1]}) rotate(${s === "left" ? -90 : s === "right" ? 90 : 0})`}
              fontSize={Math.min(0.4 * k, setbacks[s] * 0.6)}
              fill="#4f6b32"
              fontWeight={600}
              dominantBaseline="central"
            >
              {short(setbacks[s], unit)} {unit} open
            </text>
          ))}
        </g>
      }
    >
      {fits && <rect x={setbacks.left} y={setbacks.front} width={bw} height={bd} fill="#fff" stroke={INK} strokeWidth={0.07 * k} strokeDasharray={`${0.35 * k} ${0.2 * k}`} style={{ transition: "all 300ms ease" }} />}
      {share > 0 && <rect x={mid.x - hw / 2} y={mid.y - hd / 2} width={hw} height={hd} rx={0.15 * k} fill="#fff3cf" stroke="#e2b93b" strokeWidth={0.08 * k} style={{ transition: "all 300ms ease" }} />}
    </Frame>
  );
}

// ---------------------------------------------------------------- a floor of an option

/** The largest rectangle inside a room: where its name goes, and its size. */
export function mainRect(poly: Point[]): { x: number; y: number; w: number; h: number } {
  const xs = [...new Set(poly.map((p) => Math.round(p.x * 1000) / 1000))].sort((a, b) => a - b);
  const ys = [...new Set(poly.map((p) => Math.round(p.y * 1000) / 1000))].sort((a, b) => a - b);
  let best = { x: xs[0], y: ys[0], w: 0, h: 0 };
  for (let i = 0; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++)
      for (let a = 0; a < ys.length; a++)
        for (let b = a + 1; b < ys.length; b++) {
          const w = xs[j] - xs[i];
          const h = ys[b] - ys[a];
          if (w * h <= best.w * best.h) continue;
          let inside = true;
          for (let u = i; inside && u < j; u++) for (let v = a; inside && v < b; v++) inside = pointInPolygon({ x: (xs[u] + xs[u + 1]) / 2, y: (ys[v] + ys[v + 1]) / 2 }, poly);
          if (inside) best = { x: xs[i], y: ys[a], w, h };
        }
  return best;
}

const inch = (m: number) => Math.round(m / 0.0254) * 0.0254;
/** "10'-6" × 12'-0"" */
export const sizeText = (r: { w: number; h: number }, unit: Unit) => (unit === "ft" ? `${feetInches(inch(r.w))} × ${feetInches(inch(r.h))}` : `${r.w.toFixed(2)} × ${r.h.toFixed(2)} m`);

function RoomName({ room, unit, k, small }: { room: Room; unit: Unit; k: number; small?: boolean }) {
  const r = React.useMemo(() => mainRect(room.polygon), [room.polygon]);
  if (r.w < 0.4 || r.h < 0.4) return null;
  // narrow and long rooms read from the side
  const turned = r.h > r.w * 1.6 && r.w < 1.9;
  const [W, H] = turned ? [r.h, r.w] : [r.w, r.h];
  const words = room.name.split(" ");
  const fits = (l: string[]) => Math.min(0.4 * k, (W * 0.92) / (Math.max(...l.map((s) => s.length)) * 0.56), (H * 0.8) / (l.length + 1));
  const half = Math.ceil(words.length / 2);
  const two = [words.slice(0, half).join(" "), words.slice(half).join(" ")];
  const lines = words.length > 1 && fits([room.name]) < fits(two) * 0.95 ? two : [room.name];
  const fs = Math.max(0.17 * k, fits(lines));
  const size = small ? "" : sizeText(r, unit);
  const fs2 = Math.min(fs * 0.78, (W * 0.94) / (size.length * 0.52 || 1));
  const n = lines.length;
  return (
    <g transform={`translate(${r.x + r.w / 2} ${-(r.y + r.h / 2)}) ${turned ? "rotate(-90)" : ""}`} textAnchor="middle" pointerEvents="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={fs * 0.22} paintOrder="stroke" strokeLinejoin="round">
      {lines.map((l, i) => (
        <text key={i} y={(i - (n - 1) / 2 - (size ? 0.42 : 0)) * fs * 1.12} fontSize={fs} fontWeight={650} fill={INK} dominantBaseline="central">
          {l}
        </text>
      ))}
      {size && fs2 > 0.11 * k && (
        <text y={((n - 1) / 2 + 0.62) * fs * 1.12} fontSize={fs2} fill="#4d545b" dominantBaseline="central">
          {size}
        </text>
      )}
    </g>
  );
}

function Building({ plan, furniture, picked, onRoom, thumb }: { plan: FloorPlan; furniture: boolean; picked?: string | null; onRoom?: (r: Room) => void; thumb?: boolean }) {
  const walls = React.useMemo(() => new Map(plan.walls.map((w) => [w.id, w])), [plan.walls]);
  const objects = React.useMemo(() => {
    const all = [...(plan.objects ?? []), ...(furniture ? sampleFurniture(plan) : [])];
    return all.sort((a, b) => Number(!FLAT.has(a.item)) - Number(!FLAT.has(b.item)));
  }, [plan, furniture]);
  const solid = React.useMemo(
    () => plan.walls.filter((w) => wallLength(w) > 1e-6).flatMap((w) => wallSolidIntervals(w, plan.openings, plan.walls).map((iv) => ({ low: (w.height ?? 3) < 2, poly: wallSegmentPolygon(w, iv.from, iv.to) }))),
    [plan],
  );
  const thin = thumb ? 0.5 : 0.8;
  return (
    <>
      {objects.filter((o) => FLAT.has(o.item)).map((o) => (
        <g key={o.id} transform={objectTransform(o)}>
          <Prims prims={objectPrims(o)} body={objectBody(o)} ink="#9aa0a6" lineW={thin} thinW={thin / 2} />
        </g>
      ))}
      {plan.rooms.map((r) => (
        <polygon
          key={r.id}
          points={pts(r.polygon)}
          fill={TINT[r.kind ?? ""] ?? "#f7f5f0"}
          onClick={onRoom && (() => onRoom(r))}
          className={onRoom ? "cursor-pointer transition-[filter] hover:brightness-95" : undefined}
        >
          {onRoom && <title>{`${r.name}, ${Math.round(m2ToSqft(polygonArea(r.polygon)))} sq ft – click to change it`}</title>}
        </polygon>
      ))}
      <g pointerEvents="none">
        {objects.filter((o) => !FLAT.has(o.item)).map((o) => (
          <g key={o.id} transform={objectTransform(o)} opacity={0.85}>
            <Prims prims={objectPrims(o)} body={objectBody(o)} ink="#767d85" lineW={thin} thinW={thin / 2} />
          </g>
        ))}
        {solid.map((s, i) => (
          <polygon key={i} points={pts(s.poly)} fill={s.low ? "#8b939b" : INK} />
        ))}
        {plan.openings.map((o) => {
          const w = walls.get(o.wall_id);
          if (!w) return null;
          const { lines, dashed } = openingLines(w, o);
          const main = o.kind === "door" && o.width > 1.01;
          const c = add(w.start, scale(wallDir(w), o.position));
          const a = sub(c, scale(wallDir(w), o.width / 2));
          const b = add(c, scale(wallDir(w), o.width / 2));
          return (
            <g key={o.id} fill="none" stroke={o.kind === "window" || o.kind === "ventilator" ? "#2b7bb9" : INK} strokeWidth={thin} vectorEffect="non-scaling-stroke">
              {main && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e0a800" strokeWidth={thumb ? 2 : 4} vectorEffect="non-scaling-stroke" />}
              {lines.map((l, i) => (
                <polyline key={i} points={pts(l)} vectorEffect="non-scaling-stroke" />
              ))}
              {!thumb && dashed.map((l, i) => <polyline key={`d${i}`} points={pts(l)} strokeDasharray="3 2" strokeOpacity={0.6} vectorEffect="non-scaling-stroke" />)}
            </g>
          );
        })}
        {plan.rooms.filter((r) => r.id === picked).map((r) => (
          <polygon key={r.id} points={pts(r.polygon)} fill="#1f6fc4" fillOpacity={0.12} stroke="#1f6fc4" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    </>
  );
}

export function PlanDrawing({
  plan,
  plot,
  house,
  unit,
  furniture = true,
  zones = false,
  picked,
  onRoom,
}: {
  plan: FloorPlan;
  plot: Plot;
  house: { x: number; y: number; width: number; depth: number };
  unit: Unit;
  furniture?: boolean;
  /** Show the nine vastu zones over the house. */
  zones?: boolean;
  picked?: string | null;
  onRoom?: (r: Room) => void;
}) {
  const k = Math.max(plot.width * 1.15, plot.depth) / 12;
  const north = northFor(plot.facing);
  return (
    <Frame
      plot={plot}
      unit={unit}
      over={
        <>
          {plan.rooms.map((r) => (
            <RoomName key={r.id} room={r} unit={unit} k={k} />
          ))}
          {zones && (
            <g pointerEvents="none">
              {[0, 1, 2].flatMap((i) =>
                [0, 1, 2].map((j) => {
                  const zw = house.width / 3;
                  const zd = house.depth / 3;
                  const x = house.x + i * zw;
                  const y = -(house.y + (j + 1) * zd);
                  const mid = i === 1 && j === 1;
                  const up = (Math.atan2(i - 1, j - 1) * 180) / Math.PI;
                  const d = dirAt(up, north);
                  // names sit on the outer walls, clear of the room names
                  const tx = mid ? x : house.x + (i * house.width) / 2;
                  const ty = mid ? y : -(house.y + (j * house.depth) / 2);
                  const w = (mid ? 1.35 : 0.72) * k;
                  return (
                    <g key={`${i}${j}`}>
                      <rect x={x} y={y} width={zw} height={zd} fill={(i + j) % 2 ? "#7a3e9d" : "#c78b00"} fillOpacity={0.1} stroke="#7a3e9d" strokeOpacity={0.7} strokeWidth={1.4} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                      <g transform={`translate(${tx} ${ty})`}>
                        <rect x={-w / 2} y={-0.26 * k} width={w} height={0.52 * k} rx={0.12 * k} fill="#7a3e9d" />
                        <text fontSize={0.34 * k} fontWeight={700} fill="#fff" textAnchor="middle" dominantBaseline="central">
                          {mid ? "Centre" : d}
                        </text>
                      </g>
                    </g>
                  );
                }),
              )}
            </g>
          )}
        </>
      }
    >
      <Building plan={plan} furniture={furniture} picked={picked} onRoom={onRoom} />
    </Frame>
  );
}

/** A small picture of a floor for the option cards. */
export function PlanThumb({ plan, plot }: { plan: FloorPlan; plot: Plot }) {
  const pad = Math.max(plot.width, plot.depth) * 0.02;
  return (
    <svg viewBox={`${-pad} ${-plot.depth - pad} ${plot.width + 2 * pad} ${plot.depth + 2 * pad}`} className="block size-full" aria-hidden>
      <rect x={0} y={-plot.depth} width={plot.width} height={plot.depth} fill="#eaf2df" />
      <g transform="scale(1 -1)">
        <Building plan={plan} furniture={false} thumb />
      </g>
    </svg>
  );
}
