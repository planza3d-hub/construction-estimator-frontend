"use client";
// One floor from above. Members can be picked; in edit mode columns move.
import * as React from "react";
import type { FloorPlan } from "@/lib/types";
import { gridOf, heat } from "@/lib/structure/read";
import type { Design, GivenColumn, P, Pick } from "@/lib/structure/types";
import { cn } from "@/lib/utils";

const S = 100; // drawing units for a metre
const flat = (poly: P[]) => poly.map((p) => `${p[0] * S},${-p[1] * S}`).join(" ");

export interface Editing {
  columns: GivenColumn[];
  sel: number | null;
  adding: boolean;
}

export function PlanView({ d, still, plan, floor, slabs, pick, onPick, onHover, edit, onEdit }: { d: Design; still: Design; plan?: FloorPlan; floor: number; slabs: boolean; pick: Pick | null; onPick: (p: Pick | null) => void; onHover: (p: Pick | null) => void; edit: Editing | null; onEdit: (e: Editing) => void }) {
  const svg = React.useRef<SVGSVGElement>(null);
  const [ghost, setGhost] = React.useState<P | null>(null);
  const drag = React.useRef<number | null>(null);
  const grid = gridOf(d.columns);
  const beams = d.beams.filter((b) => b.floor === floor);
  const plates = d.slabs.filter((s) => s.floor === floor);
  const ledges = d.ledges.filter((s) => s.floor === floor);
  const walls = plan?.walls ?? [];
  // from the saved design: the plan must not slide away under a drag
  const pts: P[] = [...still.columns.map((c) => c.at), ...still.slabs.flatMap((s) => s.polygon), ...still.ledges.flatMap((s) => s.polygon)];
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const m = 1.5;

  const place = (e: React.PointerEvent): P => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [q.x / S, -q.y / S];
  };
  /** On a wall's middle line when close to it, else on whole 50 mm. */
  const snap = (p: P, skip?: number): P => {
    const near = (v: number, lines: number[]) => {
      const best = lines.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity);
      return Math.abs(best - v) < 0.14 ? best : Math.round(v * 20) / 20;
    };
    const others = (edit?.columns ?? []).filter((_, i) => i !== skip);
    const up = walls.filter((w) => Math.abs(w.start.x - w.end.x) < 0.01).map((w) => w.start.x);
    const across = walls.filter((w) => Math.abs(w.start.y - w.end.y) < 0.01).map((w) => w.start.y);
    const round = (v: number) => Math.round(v * 1000) / 1000;
    return [round(near(p[0], [...up, ...others.map((c) => c.x)])), round(near(p[1], [...across, ...others.map((c) => c.y)]))];
  };
  const move = (i: number, p: P) => onEdit({ ...edit!, sel: i, columns: edit!.columns.map((c, k) => (k === i ? { ...c, x: p[0], y: p[1] } : c)) });
  const isPick = (kind: Pick["kind"], id: string) => pick?.kind === kind && pick.id === id;
  const act = (p: Pick) =>
    edit
      ? {}
      : {
          role: "button" as const,
          tabIndex: 0,
          onClick: (e: React.MouseEvent) => (e.stopPropagation(), onPick(p)),
          onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p)),
          onPointerEnter: () => onHover(p),
          onPointerLeave: () => onHover(null),
          className: "cursor-pointer outline-none transition-[opacity] hover:opacity-80 focus-visible:opacity-80",
        };

  return (
    <svg
      ref={svg}
      viewBox={`${(x0 - m) * S} ${-(y1 + m) * S} ${(x1 - x0 + 2 * m) * S} ${(y1 - y0 + 2 * m) * S}`}
      className={cn("absolute inset-0 size-full select-none outline-none p-3 pb-24 pt-32 sm:pt-28", edit && "touch-none", edit?.adding && "cursor-crosshair")}
      role="group"
      aria-label={`Plan of ${d.floors[floor].name.toLowerCase()}`}
      onClick={(e) => e.target === e.currentTarget && !edit && onPick(null)}
      onPointerMove={(e) => {
        if (!edit) return;
        if (drag.current !== null) move(drag.current, snap(place(e), drag.current));
        else if (edit.adding) setGhost(snap(place(e)));
      }}
      tabIndex={-1}
      onKeyDown={(e) => {
        const c = edit && edit.sel !== null ? edit.columns[edit.sel] : null;
        if (!edit || !c) return;
        const by = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
        if (by) {
          e.preventDefault();
          move(edit.sel!, [Math.round((c.x + by[0]) * 1000) / 1000, Math.round((c.y + by[1]) * 1000) / 1000]);
        } else if ((e.key === "Delete" || e.key === "Backspace") && edit.columns.length > 4) {
          e.preventDefault();
          onEdit({ ...edit, sel: null, columns: edit.columns.filter((_, k) => k !== edit.sel) });
        }
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => setGhost(null)}
      onPointerDown={(e) => {
        if (!edit || (e.target as Element).closest("[data-column]")) return;
        if (!edit.adding) return onEdit({ ...edit, sel: null });
        const [x, y] = snap(place(e));
        if (edit.columns.some((c) => Math.hypot(c.x - x, c.y - y) < 0.4)) return;
        onEdit({ columns: [...edit.columns, { x, y }], sel: edit.columns.length, adding: false });
        setGhost(null);
        // so that the arrow keys move it straight away
        svg.current?.focus({ preventScroll: true });
      }}
    >
      {/* grid */}
      <g stroke="#fff" strokeOpacity={0.22} strokeWidth={1.2} strokeDasharray="28 8 5 8">
        {grid.xs.map((l) => <line key={l.name} x1={l.at * S} x2={l.at * S} y1={-(y1 + 0.75) * S} y2={-(y0 - 0.5) * S} />)}
        {grid.ys.map((l) => <line key={l.name} y1={-l.at * S} y2={-l.at * S} x1={(x0 - 0.75) * S} x2={(x1 + 0.5) * S} />)}
      </g>
      <g fontSize={22} fontWeight={600} textAnchor="middle" fill="#fff" fillOpacity={0.85}>
        {grid.xs.map((l) => <g key={l.name}><circle cx={l.at * S} cy={-(y1 + 1) * S} r={22} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={1.4} /><text x={l.at * S} y={-(y1 + 1) * S + 8}>{l.name}</text></g>)}
        {grid.ys.map((l) => <g key={l.name}><circle cy={-l.at * S} cx={(x0 - 1) * S} r={22} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={1.4} /><text y={-l.at * S + 8} x={(x0 - 1) * S}>{l.name}</text></g>)}
      </g>
      {/* walls */}
      <g fill="#fff" fillOpacity={edit ? 0.2 : 0.1}>
        {walls.map((w) => {
          const l = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) || 1;
          const [nx, ny] = [(-(w.end.y - w.start.y) / l) * (w.thickness / 2), ((w.end.x - w.start.x) / l) * (w.thickness / 2)];
          return <polygon key={w.id} points={flat([[w.start.x + nx, w.start.y + ny], [w.end.x + nx, w.end.y + ny], [w.end.x - nx, w.end.y - ny], [w.start.x - nx, w.start.y - ny]])} />;
        })}
      </g>
      {slabs && plates.map((s) => {
        const c = s.polygon.reduce((a, p) => [a[0] + p[0] / s.polygon.length, a[1] + p[1] / s.polygon.length] as P, [0, 0] as P);
        if (!s.design)
          return (
            <g key={s.id}>
              <polygon points={flat(s.polygon)} fill="none" stroke="#fff" strokeOpacity={0.18} strokeDasharray="10 8" />
              <text x={c[0] * S} y={-c[1] * S + 6} textAnchor="middle" fontSize={20} fill="#fff" fillOpacity={0.55}>{s.usage === "stair" ? "Stairs" : "Open"}</text>
            </g>
          );
        const on = isPick("slab", s.id);
        return (
          <g key={s.id} {...act({ kind: "slab", id: s.id })} aria-label={`Slab ${s.mark}, ${Math.round(s.used * 100)} % used`}>
            <polygon points={flat(s.polygon)} fill={heat(s.used, s.ok)} fillOpacity={on ? 0.5 : 0.2} stroke={on ? "#f7ce51" : "none"} strokeWidth={4} />
            {!edit && <text x={c[0] * S} y={-c[1] * S + 7} textAnchor="middle" fontSize={22} fontWeight={600} fill="#fff" fillOpacity={0.85} pointerEvents="none">{s.mark}</text>}
          </g>
        );
      })}
      {slabs && ledges.map((s) => <polygon key={s.id} {...act({ kind: "ledge", id: s.id })} aria-label={`Projection ${s.mark}`} points={flat(s.polygon)} fill={heat(s.used, s.ok)} fillOpacity={isPick("ledge", s.id) ? 0.5 : 0.14} stroke={isPick("ledge", s.id) ? "#f7ce51" : "#fff"} strokeOpacity={isPick("ledge", s.id) ? 1 : 0.35} strokeWidth={isPick("ledge", s.id) ? 4 : 1.5} strokeDasharray={isPick("ledge", s.id) ? undefined : "12 7"} />)}
      {beams.map((b) => {
        const across = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);
        const w = (b.width / 1000) * S;
        const on = isPick("beam", b.id);
        const [x, y] = [Math.min(b.a[0], b.b[0]) * S, -Math.max(b.a[1], b.b[1]) * S];
        const [mx, my] = [((b.a[0] + b.b[0]) / 2) * S, (-(b.a[1] + b.b[1]) / 2) * S];
        return (
          <g key={b.id} {...act({ kind: "beam", id: b.id })} aria-label={`Beam ${b.mark}, ${Math.round(b.used * 100)} % used`}>
            <rect x={across ? x : x - w / 2} y={across ? y - w / 2 : y} width={across ? b.length * S : w} height={across ? w : b.length * S} rx={2} fill={heat(b.used, b.ok)} stroke={on ? "#f7ce51" : "#14181c"} strokeWidth={on ? 5 : 1.5} />
            {!edit && b.length > 1.3 && <text transform={`translate(${across ? mx : mx - w / 2 - 6} ${across ? my - w / 2 - 6 : my})${across ? "" : " rotate(-90)"}`} textAnchor="middle" fontSize={16} fill="#fff" fillOpacity={0.75} pointerEvents="none">{b.mark}</text>}
          </g>
        );
      })}
      {!edit &&
        d.columns.filter((c) => c.top >= floor).map((c) => {
          const on = isPick("column", c.id);
          const s = c.storeys.find((q) => q.floor === Math.max(floor, 0));
          const [w, h] = [(c.bx / 1000) * S, (c.by / 1000) * S];
          return (
            <g key={c.id} {...act({ kind: "column", id: c.id, floor })} aria-label={`Column ${c.name}, ${Math.round((s?.used ?? c.used) * 100)} % used`}>
              <rect x={c.at[0] * S - 22} y={-c.at[1] * S - 22} width={44} height={44} fill="transparent" />
              <rect x={c.at[0] * S - w / 2} y={-c.at[1] * S - h / 2} width={w} height={h} rx={2} fill={heat(s?.used ?? c.used, c.ok)} stroke={on ? "#f7ce51" : "#fff"} strokeWidth={on ? 6 : 2.5} />
              <text x={c.at[0] * S + w / 2 + 6} y={-c.at[1] * S - h / 2 - 6} fontSize={17} fontWeight={600} fill="#fff" pointerEvents="none">{c.mark}</text>
            </g>
          );
        })}
      {edit?.columns.map((c, i) => {
        const on = edit.sel === i;
        // as it was designed last, until the next answer is there
        const it = d.columns.find((q) => Math.hypot(q.at[0] - c.x, q.at[1] - c.y) < 0.3);
        const [w, h] = [(c.bx ?? (it ? it.bx / 1000 : 0.23)) * S, (c.by ?? (it ? it.by / 1000 : 0.3)) * S];
        return (
          <g
            key={i}
            data-column
            role="button"
            tabIndex={0}
            aria-label={`Column ${i + 1} at ${c.x.toFixed(2)}, ${c.y.toFixed(2)}. Arrow keys move it, Delete takes it away.`}
            className="cursor-grab outline-none active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              svg.current?.setPointerCapture(e.pointerId);
              drag.current = i;
              onEdit({ ...edit, sel: i, adding: false });
            }}
            onFocus={() => edit.sel !== i && onEdit({ ...edit, sel: i })}
          >
            <circle cx={c.x * S} cy={-c.y * S} r={34} fill="#f7ce51" fillOpacity={on ? 0.28 : 0} />
            <rect x={c.x * S - w / 2} y={-c.y * S - h / 2} width={w} height={h} rx={2} fill={it ? heat(it.used, it.ok) : "#fff"} stroke={on ? "#f7ce51" : "#fff"} strokeWidth={on ? 6 : 2.5} />
            {on && <text x={c.x * S} y={-c.y * S - 44} textAnchor="middle" fontSize={18} fontWeight={600} fill="#f7ce51">{(c.x - grid.xs[0].at).toFixed(2)} · {(c.y - grid.ys[0].at).toFixed(2)} m</text>}
          </g>
        );
      })}
      {edit?.adding && ghost && <rect x={ghost[0] * S - 11.5} y={-ghost[1] * S - 15} width={23} height={30} fill="#f7ce51" fillOpacity={0.6} pointerEvents="none" />}
    </svg>
  );
}
