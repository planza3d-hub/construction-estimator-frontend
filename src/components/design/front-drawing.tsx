"use client";
// The front as an elevation drawing: straight on, to scale, with levels,
// widths and the list of finishes. Made from the same shapes as the 3D view.
import * as React from "react";
import { Download, Printer } from "lucide-react";
import { type FittedFront, type Shape, crownOf } from "@/lib/design/front-fit";
import { openingsSeen } from "@/lib/design/front-sheet";
import { FRONT_MATERIALS } from "@/lib/design/front-words";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const INK = "#1f2937";
const m = (v: number) => v.toFixed(2);

/** What a shape covers on the drawing, and how near it is. */
function flat(s: Shape): { near: number; draw: (key: React.Key) => React.ReactNode } {
  const line = s.s === "box" && s.skin ? {} : { stroke: INK, strokeOpacity: 0.45, strokeWidth: 0.008 };
  const look = { fill: s.material === "light" ? "#ffe9bd" : s.color, fillOpacity: s.material === "glass" ? 0.35 : 1, ...line };
  const pattern = { stone: "stone", granite: "", brick: "brick", roof_tile: "tile", teak: s.level ? "level" : "upright", walnut: s.level ? "level" : "upright", oak: s.level ? "level" : "upright", leaf: "leaf" }[s.material];
  const rect = (key: React.Key, x0: number, x1: number, z0: number, z1: number) => {
    const at = { x: x0, y: -z1, width: Math.max(0.004, x1 - x0), height: Math.max(0.004, z1 - z0) };
    return (
      <g key={key}>
        <rect {...at} {...look} />
        {pattern && at.width * at.height > 0.12 && <rect {...at} fill={`url(#fe-${pattern})`} />}
      </g>
    );
  };
  const path = (points: [number, number][]) => `M${points.map(([x, z]) => `${m(x)} ${(-z).toFixed(2)}`).join("L")}Z`;
  switch (s.s) {
    case "box": {
      const [w, d] = [s.x1 - s.x0, s.v1 - s.v0];
      const half = s.turn ? (Math.abs(Math.cos(s.turn)) * w + Math.abs(Math.sin(s.turn)) * d) / 2 : w / 2;
      const c = (s.x0 + s.x1) / 2;
      return { near: s.v0, draw: (k) => rect(k, c - half, c + half, s.z0, s.z1) };
    }
    case "poly":
      return { near: s.v0, draw: (k) => <path key={k} d={[s.points, ...(s.holes ?? [])].map(path).join("")} fillRule="evenodd" {...look} /> };
    case "side": {
      const z = s.points.map((p) => p[1]);
      return { near: Math.min(...s.points.map((p) => p[0])), draw: (k) => rect(k, s.x0, s.x1, Math.min(...z), Math.max(...z)) };
    }
    case "cyl": {
      const d: [number, number][] = [[s.x - s.r0, s.z0], [s.x + s.r0, s.z0], [s.x + s.r1, s.z1], [s.x - s.r1, s.z1]];
      return { near: s.v - Math.max(s.r0, s.r1), draw: (k) => <path key={k} d={path(d)} {...look} /> };
    }
    case "dome":
      return { near: s.v - s.r, draw: (k) => <path key={k} d={`M${m(s.x - s.r)} ${(-s.z).toFixed(2)}A${m(s.r)} ${m(s.h)} 0 0 1 ${m(s.x + s.r)} ${(-s.z).toFixed(2)}Z`} {...look} /> };
    default:
      return {
        near: s.v,
        draw: (k) => (
          <text key={k} x={(s.x0 + s.x1) / 2} y={-(s.z0 + s.z1) / 2} fontSize={Math.min((s.z1 - s.z0) * 0.7, ((s.x1 - s.x0) / Math.max(3, s.text.length)) * 1.7)} textAnchor="middle" dominantBaseline="central" fill={s.color} fontFamily="Georgia, serif">
            {s.text}
          </text>
        ),
      };
  }
}

export const FrontSvg = React.memo(function FrontSvg({ front, title, plain, className, svgRef }: { front: FittedFront; title?: string; /** Only the picture, without measures. */ plain?: boolean; className?: string; svgRef?: React.Ref<SVGSVGElement> }) {
  const { sheet, design } = front;
  const own = React.useId().replace(/\W/g, "");
  const list = React.useMemo(() => {
    const out: { near: number; draw: (key: React.Key) => React.ReactNode }[] = [];
    const real = front.replaces.rails ? { ...sheet, faces: sheet.open } : sheet;
    for (const f of real.faces) {
      const wall = f.kind !== "window" && f.kind !== "door" && f.kind !== "gap";
      if (f.kind === "parapet" && (front.replaces.parapet || design.parapet.style === "none")) continue;
      const fill = wall ? (f.kind === "plinth" ? design.plinth.color : design.wall.color) : f.kind === "window" ? "#8fa9b5" : "#4b4f55";
      // further back is a little darker
      const deep = Math.min(0.22, Math.max(0, f.v - sheet.front - 0.3) * 0.06);
      out.push({
        near: wall ? f.v : f.v + 0.09,
        draw: (k) => (
          <g key={k}>
            <rect x={f.x0} y={-f.z1} width={f.x1 - f.x0} height={f.z1 - f.z0} fill={fill} stroke={wall ? fill : INK} strokeWidth={0.008} />
            {deep > 0.02 && <rect x={f.x0} y={-f.z1} width={f.x1 - f.x0} height={f.z1 - f.z0} fill="#000" opacity={deep} />}
          </g>
        ),
      });
    }
    for (const o of openingsSeen(real, ["window"])) {
      const [w, h, t] = [o.x1 - o.x0, o.z1 - o.z0, 0.05];
      out.push({
        near: o.v - 0.0005,
        draw: (k) => (
          <g key={k} fill="none" stroke={design.windows.frame} strokeWidth={t}>
            <rect x={o.x0 + t / 2} y={-o.z1 + t / 2} width={Math.max(0.01, w - t)} height={Math.max(0.01, h - t)} />
            {w > 1.1 && <line x1={(o.x0 + o.x1) / 2} x2={(o.x0 + o.x1) / 2} y1={-o.z0} y2={-o.z1} />}
          </g>
        ),
      });
    }
    for (const s of front.shapes) if (s.of !== "Gate" && s.of !== "Compound wall") out.push(flat(s));
    return out.sort((a, b) => b.near - a.near);
  }, [front, sheet, design]);

  const top = crownOf(front);
  const W = sheet.width;
  const names = ["Ground", "Floor level", ...sheet.storeys.slice(1).map((s) => s.label), "Roof slab", "Top of parapet"];
  const levels = [...sheet.levels, sheet.top];
  const finishes = [
    ["Walls", design.wall],
    ...(design.ground ? [["Ground floor", design.ground] as const] : []),
    ["Base", design.plinth],
    ...design.elements.filter((e, i, l) => l.findIndex((x) => x.material === e.material && x.color === e.color) === i).map((e) => [e.name, e] as const),
    ["Main door", design.door],
  ] as [string, { material: string; color: string }][];
  const fs = Math.max(0.17, W / 62);
  const rows = Math.ceil(finishes.length / 2);
  const box = plain ? [-1, -top - 0.4, W + 2, top + 0.9] : [-W * 0.16 - 1.2, -top - 1.6, W * 1.16 + 3.4, top + 3.2 + fs * 1.9 * (rows + 1)];
  const text = { fontFamily: "Arial, Helvetica, sans-serif", fontSize: fs, fill: INK };
  const marks = design.made_for.x;
  return (
    <svg ref={svgRef} viewBox={box.join(" ")} className={className} role="img" aria-label={`Front elevation${title ? ` of ${title}` : ""}`} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id={`fe-brick${own}`} width={0.24} height={0.16} patternUnits="userSpaceOnUse">
          <path d="M0 0H.24M0 .08H.24M.06 0V.08M.18 .08V.16" stroke="#000" strokeOpacity={0.28} strokeWidth={0.008} fill="none" />
        </pattern>
        <pattern id={`fe-stone${own}`} width={0.9} height={0.45} patternUnits="userSpaceOnUse">
          <path d="M0 0H.9M0 .15H.9M0 .3H.9M.2 0V.15M.62 0V.15M.4 .15V.3M.78 .15V.3M.12 .3V.45M.55 .3V.45" stroke="#000" strokeOpacity={0.25} strokeWidth={0.008} fill="none" />
        </pattern>
        <pattern id={`fe-tile${own}`} width={0.24} height={0.18} patternUnits="userSpaceOnUse">
          <path d="M0 .02Q.06 .16 .12 .02Q.18 .16 .24 .02" stroke="#000" strokeOpacity={0.35} strokeWidth={0.012} fill="none" />
        </pattern>
        <pattern id={`fe-upright${own}`} width={0.15} height={1} patternUnits="userSpaceOnUse">
          <path d="M0 0V1" stroke="#000" strokeOpacity={0.22} strokeWidth={0.01} />
        </pattern>
        <pattern id={`fe-level${own}`} width={1} height={0.15} patternUnits="userSpaceOnUse">
          <path d="M0 0H1" stroke="#000" strokeOpacity={0.22} strokeWidth={0.01} />
        </pattern>
        <pattern id={`fe-leaf${own}`} width={0.2} height={0.2} patternUnits="userSpaceOnUse">
          <circle cx={0.05} cy={0.06} r={0.045} fill="#000" fillOpacity={0.16} />
          <circle cx={0.15} cy={0.15} r={0.04} fill="#fff" fillOpacity={0.2} />
        </pattern>
      </defs>
      {!plain && <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill="#ffffff" />}
      <g>{list.map((d, i) => named(d.draw(i), own))}</g>
      <line x1={-0.9} x2={W + 0.9} y1={0} y2={0} stroke={INK} strokeWidth={0.04} />
      {!plain && (
        <>
          {title && (
            <text {...text} x={0} y={-top - 0.9} fontSize={fs * 1.35} fontWeight={700}>
              {title}: front elevation
            </text>
          )}
          {levels.map((z, i) => (
            <g key={i}>
              <line x1={-0.25} x2={-0.9} y1={-z} y2={-z} stroke={INK} strokeWidth={0.015} />
              <text {...text} x={-1} y={-z + fs * 0.35} textAnchor="end">
                {z ? `+${m(z)}` : "±0.00"}
              </text>
              <text {...text} x={W + 0.95} y={-z + fs * 0.35} fontSize={fs * 0.85} fillOpacity={0.75}>
                {names[i] ?? ""}
              </text>
              <line x1={W + 0.2} x2={W + 0.85} y1={-z} y2={-z} stroke={INK} strokeWidth={0.015} />
            </g>
          ))}
          {[marks, [0, W]].map((l, r) => {
            const y = 0.5 + r * fs * 2.2;
            return (
              <g key={r}>
                <line x1={l[0]} x2={l[l.length - 1]} y1={y} y2={y} stroke={INK} strokeWidth={0.015} />
                {l.map((x, i) => (
                  <line key={i} x1={x} x2={x} y1={y - 0.1} y2={y + 0.1} stroke={INK} strokeWidth={0.02} />
                ))}
                {l.slice(1).map((x, i) => (
                  <text key={i} {...text} x={(x + l[i]) / 2} y={y - 0.07} textAnchor="middle" fontSize={x - l[i] < fs * 2.6 ? fs * 0.6 : fs * 0.9}>
                    {m(x - l[i])}
                  </text>
                ))}
              </g>
            );
          })}
          {finishes.map(([name, f], i) => {
            const x = i % 2 ? W * 0.55 : 0;
            const y = 1.1 + fs * 4 + Math.floor(i / 2) * fs * 1.9;
            return (
              <g key={i}>
                <rect x={x} y={y - fs} width={fs * 1.5} height={fs * 1.2} fill={f.color} stroke={INK} strokeWidth={0.01} />
                <text {...text} x={x + fs * 2} y={y} fontSize={fs * 0.9}>
                  {name}: {FRONT_MATERIALS[f.material as keyof typeof FRONT_MATERIALS]?.toLowerCase() ?? f.material}
                </text>
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
});

/** Patterns carry the drawing's own mark, so two drawings on a page don't mix. */
function named(node: React.ReactNode, own: string): React.ReactNode {
  if (!React.isValidElement<{ children?: React.ReactNode; fill?: string }>(node)) return node;
  const { children, fill } = node.props;
  const kids = React.Children.map(children, (c) => named(c, own));
  return React.cloneElement(node, { ...(typeof fill === "string" && fill.startsWith("url(#fe-") ? { fill: fill.replace(")", `${own})`) } : {}) }, kids);
}

/** The drawing, large, to save or print. */
export function FrontDrawing({ front, title, open, onOpenChange }: { front: FittedFront; title: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const ref = React.useRef<SVGSVGElement>(null);
  const source = () => new XMLSerializer().serializeToString(ref.current!);
  const save = async () => {
    const [, , w, h] = ref.current!.viewBox.baseVal ? [0, 0, ref.current!.viewBox.baseVal.width, ref.current!.viewBox.baseVal.height] : [0, 0, 3, 2];
    const img = new Image();
    const wide = 3200;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source().replace("<svg ", `<svg width="${wide}" height="${Math.round((wide * h) / w)}" `))}`;
    await img.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [wide, Math.round((wide * h) / w)];
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${title.replace(/[^\w-]+/g, "_") || "house"}_front_elevation.png`;
    a.click();
  };
  const print = () => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0";
    document.body.appendChild(f);
    const d = f.contentDocument!;
    d.body.innerHTML = source();
    const st = d.createElement("style");
    st.textContent = "@page{size:A3 landscape;margin:10mm}body{margin:0}svg{width:100%;height:95vh}";
    d.head.appendChild(st);
    f.contentWindow!.focus();
    f.contentWindow!.print();
    setTimeout(() => f.remove(), 60_000);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Front elevation drawing</DialogTitle>
          <DialogDescription>To scale, in metres. For discussion; your engineer checks projections and fixing before work starts.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65dvh] overflow-auto rounded-lg border bg-white">
          <FrontSvg front={front} title={title} svgRef={ref} className="block h-auto w-full min-w-[640px]" />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={print}>
            <Printer /> Print
          </Button>
          <Button onClick={() => void save()}>
            <Download /> Save picture
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
