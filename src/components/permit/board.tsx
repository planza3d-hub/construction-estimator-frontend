"use client";
// The site plan under the hand: the same drawing that is printed, with the
// house and everything else on it to be moved.
import * as React from "react";
import { boxOf, shapesArea } from "@/lib/permit/geo";
import { drawPrim } from "@/lib/permit/sheets";
import { sitePlan } from "@/lib/permit/plans";
import { insideHouse, marksOf } from "@/lib/permit/place";
import { MARKS, markSize, SIDES, type Facts, type Mark, type P2, type Setup } from "@/lib/permit/types";
import { cn } from "@/lib/utils";
import type { ChangeSetup } from "@/hooks/permit";

const STEP = 0.05;
const snap = (v: number) => Math.round(v / STEP) * STEP;
const cm = (v: number) => Math.round(v * 1000) / 1000;

interface Drag {
  what: string;
  from: P2;
  at: P2;
  inside: Mark[];
  /** Moves that bring a side exactly to its setback. */
  catches: [number[], number[]];
}

export function Board({ f, s, may, change, picked, onPick }: { f: Facts; s: Setup; may: boolean; change: ChangeSetup; picked: string | null; onPick: (id: string | null) => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  const svg = React.useRef<SVGSVGElement>(null);
  const [width, setWidth] = React.useState(760);
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  // so many paper millimetres that the words can be read on this screen
  const paper = Math.max(104, Math.min(210, width / 4.4));
  const b = boxOf([f.plot.corners]);
  const [W, H] = [b.x1 - b.x0, b.y1 - b.y0];
  const tight = paper < 150;
  const edge = tight ? 28 : 36;
  const den = Math.max(20, Math.ceil((Math.max(W, H * 0.72) * 1000) / (paper - 2 * edge)));
  const mm = 1000 / den;
  const view = React.useMemo(() => sitePlan(f, s, den, tight), [f, s, den, tight]);
  const html = React.useMemo(() => view.prims.map((q) => drawPrim(q, mm, true, 0, 0)).join(""), [view, mm]);
  const [over, under] = [2, 0].map((k) => (s.roads.some((r) => r.side === k && r.width > 0) ? 40 : 24));
  const frame = { x: b.x0 * mm - (paper - W * mm) / 2, y: -b.y1 * mm - over, w: paper, h: H * mm + over + under };

  const own = marksOf(f, s);
  const at: P2 = s.at ?? f.at;
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const point = (e: React.PointerEvent): P2 => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [q.x / mm, -q.y / mm];
  };
  /** The house takes along what stands inside it. */
  const moveHouse = (to: P2, from: P2, inside: Mark[]) => {
    const d: P2 = [to[0] - from[0], to[1] - from[1]];
    const ids = new Map(inside.map((m) => [m.id, m]));
    change((n) => ({ at: [cm(to[0]), cm(to[1])], marks: n.marks.map((m) => { const o = ids.get(m.id); return o ? { ...m, x: cm(o.x + d[0]), y: cm(o.y + d[1]) } : m; }) }));
  };
  const moveMark = (id: string, x: number, y: number) => change((n) => ({ marks: (n.marks.length ? n.marks : f.marks).map((m) => (m.id === id ? { ...m, x: cm(x), y: cm(y) } : m)) }));

  const start = (what: string, e: React.PointerEvent<SVGElement>) => {
    onPick(what);
    if (!may || e.button > 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const catches: Drag["catches"] = [[], []];
    if (what === "house")
      for (const q of f.spaces) {
        const [need, side] = [f.limits.setbacks[q.side].value, f.plot.edges.find((x) => x.side === q.side)];
        if (need === null || q.have === null || !side) continue;
        const d: P2 = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length];
        // only sides that run straight across or up
        if (Math.abs(d[1]) > 0.9999) catches[0].push((need - q.have) * (d[1] > 0 ? -1 : 1));
        else if (Math.abs(d[0]) > 0.9999) catches[1].push((need - q.have) * (d[0] > 0 ? 1 : -1));
      }
    const m = own.find((x) => x.id === what);
    setDrag({ what, from: point(e), at: m ? [m.x, m.y] : at, inside: s.marks.filter((x) => insideHouse(f, x)), catches });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = point(e);
    const by = ([0, 1] as const).map((k) => {
      const d = p[k] - drag.from[k];
      const near = drag.catches[k].find((c) => Math.abs(c - d) < 0.14);
      return near ?? snap(drag.at[k] + d) - drag.at[k];
    });
    const to: P2 = [drag.at[0] + by[0], drag.at[1] + by[1]];
    if (drag.what === "house") moveHouse(to, drag.at, drag.inside);
    else moveMark(drag.what, ...to);
  };
  const keys = (what: string) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return onPick(what);
    }
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    const m = own.find((x) => x.id === what);
    if (!may) return;
    if ((e.key === "Delete" || e.key === "Backspace") && m) {
      e.preventDefault();
      onPick(null);
      return change({ marks: own.filter((x) => x.id !== what) });
    }
    if (!k) return;
    e.preventDefault();
    const n = STEP * (e.shiftKey ? 10 : 1);
    if (m) moveMark(what, m.x + k[0] * n, m.y + k[1] * n);
    else moveHouse([at[0] + k[0] * n, at[1] + k[1] * n], at, s.marks.filter((x) => insideHouse(f, x)));
  };
  // the drawing follows a moment later: until then an outline shows where it is
  const ahead: P2 = [at[0] - f.at[0], at[1] - f.at[1]];
  const path = (rings: P2[][], by: P2 = [0, 0]) => rings.map((r) => `M${r.map((q) => `${(q[0] + by[0]) * mm} ${-(q[1] + by[1]) * mm}`).join("L")}Z`).join("");
  const house = path(f.ground.map((q) => q[0]), ahead);
  const lag = Math.hypot(...ahead) > 0.004;
  return (
    <div ref={box} className="overflow-hidden rounded-xl border bg-white">
      <svg
        ref={svg}
        viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
        className="block max-h-[min(74dvh,52rem)] w-full select-none"
        fontFamily="Arial, Helvetica, sans-serif"
        onPointerMove={move}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
        role="group"
        aria-label={`Site plan. Plot of ${W.toFixed(2)} by ${H.toFixed(2)} metres, house of ${shapesArea(f.ground).toFixed(0)} square metres on it.`}
      >
        <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} fill="#fff" onPointerDown={() => onPick(null)} />
        {/* our own drawing code; every word in it is escaped */}
        <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: html }} />
        <path
          d={house}
          tabIndex={0}
          role="button"
          aria-label="The house. Arrow keys move it by 5 centimetres, with shift by 50."
          aria-pressed={picked === "house"}
          fill={lag ? "#c62f22" : "transparent"}
          fillOpacity={0.12}
          stroke={picked === "house" || lag ? "#c62f22" : "transparent"}
          strokeWidth={0.7}
          className={cn("outline-none focus-visible:stroke-[#c62f22]", may && (drag?.what === "house" ? "cursor-grabbing" : "cursor-grab"))}
          style={{ touchAction: "none" }}
          onPointerDown={(e) => start("house", e)}
          onKeyDown={keys("house")}
        />
        {own.map((m) => {
          const [w, d] = markSize(m).map((v) => Math.max(v * mm, 4.5));
          const on = picked === m.id;
          return (
            <rect
              key={m.id}
              x={m.x * mm - w / 2 - 0.8}
              y={-m.y * mm - d / 2 - 0.8}
              width={w + 1.6}
              height={d + 1.6}
              rx={0.8}
              tabIndex={0}
              role="button"
              aria-pressed={on}
              aria-label={`${MARKS[m.kind].name}. Arrow keys move it, Delete removes it.`}
              fill={on ? "#c79a00" : "transparent"}
              fillOpacity={0.12}
              stroke={on ? "#a87f00" : "transparent"}
              strokeWidth={0.5}
              className={cn("outline-none hover:stroke-[#c79a00] focus-visible:stroke-[#a87f00]", may && "cursor-move")}
              style={{ touchAction: "none" }}
              onPointerDown={(e) => start(m.id, e)}
              onKeyDown={keys(m.id)}
            >
              <title>{MARKS[m.kind].name}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}

/** The four open spaces against what is asked for. */
export function Setbacks({ f }: { f: Facts }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {f.spaces.map((q) => {
        const need = f.limits.setbacks[q.side];
        const bad = q.have === null || (need.value !== null && q.have + 0.0051 < need.value);
        return (
          <li key={q.side} className={cn("rounded-lg border px-3 py-2 transition-colors", bad ? "border-danger/40 bg-danger-soft" : "bg-card")}>
            <span className="block text-xs text-muted-foreground">{SIDES[q.side]}</span>
            <span className={cn("font-semibold tabular-nums", bad && "text-danger")}>{q.have === null ? "Outside" : `${q.have.toFixed(2)} m`}</span>
            <span className="block text-xs text-muted-foreground">{need.value === null ? (need.unknown ? "limit not known" : "no limit") : `needs ${need.value.toFixed(2)} m`}</span>
          </li>
        );
      })}
    </ul>
  );
}
