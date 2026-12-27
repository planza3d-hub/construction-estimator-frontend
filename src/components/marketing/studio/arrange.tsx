"use client";
// Moving, resizing and recolouring the elements of a free design by hand.
import * as React from "react";
import { ArrowDownToLine, ArrowUpToLine, Sparkles, Trash2 } from "lucide-react";
import { inspect } from "@/lib/studio/art";
import { type Assets, freeOf, senderOf } from "@/lib/studio/draw";
import { type Brand, type Design, type Layer, SIZE } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Slider } from "@/components/ui/slider";
import type { SetDesign } from "./panels";

const NAME: Record<string, string> = { kicker: "Small line", headline: "Headline", sub: "Line below", points: "Points", big: "Price or number", small: "Its meaning", button: "Button", more: "More words", brand: "Company name", contact: "Contact", photo: "Photo", shape: "Shape", icon: "Icon", effect: "Effect", drawing: "Drawing" };
export const nameOf = (l: Layer) => (l.type === "text" || l.type === "list" ? NAME[l.part] : l.type === "drawing" ? l.name : l.type === "effect" ? l.name[0].toUpperCase() + l.name.slice(1) : NAME[l.type]);

export const setLayers = (index: number, f: (l: Layer[]) => Layer[]) => (d: Design): Design => ({
  ...d, scenes: d.scenes.map((s, n) => (n === index && s.art?.[d.format] ? { ...s, art: { ...s.art, [d.format]: f(s.art[d.format]!) } } : s)),
});
const patch = (i: number, f: (l: Layer) => Layer) => (l: Layer[]) => l.map((x, n) => (n === i ? f(x) : x));
const grow = (l: Layer, k: number): Layer => {
  const o = { ...l, w: l.w * k, h: l.h * k } as Layer;
  if (o.type === "text" || o.type === "list" || o.type === "contact") o.size *= k;
  if (o.type === "text") o.pad *= k;
  return o;
};

/** Over the picture: every element can be taken with the mouse, a finger or the arrow keys. */
export function Handles({ d, index, assets, brand, set, chosen, onChoose }: { d: Design; index: number; assets: Assets; brand: Brand; set: SetDesign; chosen: number | null; onChoose: (i: number | null) => void }) {
  const [W, H] = SIZE[d.format], layers = freeOf(d, d.scenes[index]);
  const drawn = React.useMemo(() => (layers ? inspect({ design: d, index, layers, assets, brand: senderOf(d, brand) }).drawn.filter((x) => x.words || x.box.w * x.box.h < W * H * 0.6) : []), [d, index, layers, assets, brand, W, H]);
  const from = React.useRef<{ px: number; py: number; l: Layer; wide: number; size: boolean } | null>(null);
  if (!layers) return null;
  const start = (e: React.PointerEvent<HTMLElement>, i: number, wide: number, size: boolean) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { px: e.clientX, py: e.clientY, l: layers[i], wide, size };
    onChoose(i);
  };
  const go = (e: React.PointerEvent<HTMLElement>, i: number) => {
    const f = from.current;
    if (!f) return;
    e.stopPropagation();
    const k = W / e.currentTarget.closest("[data-canvas]")!.getBoundingClientRect().width, dx = (e.clientX - f.px) * k, dy = (e.clientY - f.py) * k;
    if (Math.abs(dx) + Math.abs(dy) < 4) return;
    set(setLayers(index, patch(i, () => (f.size ? grow(f.l, Math.min(6, Math.max(0.15, (f.wide + dx) / f.wide))) : { ...f.l, x: f.l.x + dx, y: f.l.y + dy }))), `layer-${index}-${i}-${f.size}`);
  };
  const end = () => { from.current = null; };
  return (
    <div data-canvas className="absolute inset-0 overflow-hidden rounded-lg" onPointerDown={() => onChoose(null)}>
      {drawn.map((x) => {
        const on = chosen === x.index;
        return (
          <div key={x.index} className={cn("group absolute", on && "z-10")} style={{ left: `${(x.box.x / W) * 100}%`, top: `${(x.box.y / H) * 100}%`, width: `${(x.box.w / W) * 100}%`, height: `${(x.box.h / H) * 100}%`, minHeight: 14, minWidth: 14 }}>
            <button type="button" aria-label={`${nameOf(layers[x.index])}: move`} aria-pressed={on} title="Drag to move"
              onPointerDown={(e) => start(e, x.index, x.box.w, false)} onPointerMove={(e) => go(e, x.index)} onPointerUp={end} onPointerCancel={end}
              onKeyDown={(e) => {
                const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                if (m) { e.preventDefault(); onChoose(x.index); set(setLayers(index, patch(x.index, (l) => ({ ...l, x: l.x + m[0] * 8, y: l.y + m[1] * 8 }))), `key-${x.index}`); }
                if (e.key === "Delete") { e.preventDefault(); onChoose(null); set(setLayers(index, (l) => l.filter((_, n) => n !== x.index))); }
              }}
              className={cn("absolute inset-0 cursor-move touch-none rounded-sm border-2 focus-visible:outline-none", on ? "border-brand shadow-[0_0_0_1px_white]" : "border-transparent hover:border-dashed hover:border-white hover:shadow-[0_0_0_1px_rgb(0_0_0/.4)] focus-visible:border-white")} />
            {on && <span role="presentation" title="Drag to change the size" onPointerDown={(e) => start(e, x.index, x.box.w, true)} onPointerMove={(e) => go(e, x.index)} onPointerUp={end} onPointerCancel={end} className="absolute -bottom-1.5 -right-1.5 size-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-brand shadow" />}
          </div>
        );
      })}
    </div>
  );
}

const six = (c: string) => c.slice(0, 7);
/** The colours of an element that can be changed; metal and photo letters have their own. */
function colorsOf(l: Layer): string[] {
  const p = (x: { colors: string[] } | null) => x?.colors ?? [];
  const all = l.type === "text" ? [...(l.material === "plain" ? p(l.color) : []), ...p(l.ground), l.accent] : l.type === "list" ? [...p(l.color), l.markColor, l.markInk, ...p(l.card)] : l.type === "icon" ? p(l.color) : l.type === "shape" ? [...p(l.fill), l.line]
    : l.type === "drawing" ? l.shapes.flatMap((s) => [s.fill, s.line]) : l.type === "effect" ? l.colors : l.type === "brand" ? [l.color] : l.type === "contact" ? [l.color, l.accent, ...p(l.ground)] : [l.line, ...l.duo];
  return all.filter(Boolean);
}
/** Puts another colour in the place of one, wherever it stands; see-through parts stay so. */
const recolor = (l: Layer, from: string, to: string): Layer => JSON.parse(JSON.stringify(l, (k, v) => (typeof v === "string" && k !== "path" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v) && six(v) === from ? to + v.slice(7) : v))) as Layer;

function Swatch({ color, label, onChange }: { color: string; label: string; onChange: (c: string) => void }) {
  return (
    <label title={label} className="relative size-9 cursor-pointer rounded-full border shadow-xs ring-offset-2 ring-offset-card focus-within:ring-2 focus-within:ring-ring" style={{ background: color }}>
      <input type="color" aria-label={label} value={color} onChange={(e) => onChange(e.target.value.toLowerCase())} className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </label>
  );
}

/** The part of the Look panel that belongs to a free design. */
export function ArrangePanel({ d, set, index, chosen, onChoose, onAnew }: { d: Design; set: SetDesign; index: number; chosen: number | null; onChoose: (i: number | null) => void; onAnew: () => void }) {
  const layers = freeOf(d, d.scenes[index]) ?? [], l = chosen === null ? null : layers[chosen];
  // while a colour is being chosen the swatches must keep their places
  const [turn, setTurn] = React.useState<{ from: string; now: string; key: string } | null>(null);
  const count = new Map<string, number>();
  for (const s of d.scenes) for (const x of freeOf(d, s) ?? []) for (const c of colorsOf(x)) count.set(six(c), (count.get(six(c)) ?? 0) + (x.type === "drawing" ? 0.2 : x.w * x.h > 4e5 ? 3 : 1));
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map((c) => c[0]);
  const all = (from: string, to: string) => {
    set((o) => ({ ...o, scenes: o.scenes.map((s) => (s.art ? { ...s, art: Object.fromEntries(Object.entries(s.art).map(([f, x]) => [f, x.map((y) => recolor(y, from, to))])) } : s)) }), `palette-${turn?.now === from ? turn.key : from}`);
    setTurn((t) => ({ from, now: to, key: t?.now === from ? t.key : from }));
  };
  return (
    <>
      {l ? (
        <div className="space-y-3 rounded-xl border border-brand/40 bg-primary-soft/30 p-3.5">
          <div className="flex items-center gap-1"><p className="flex-1 truncate text-sm font-semibold">{nameOf(l)}</p>
            <Button type="button" size="icon-xs" variant="ghost" aria-label="To the front" title="To the front" onClick={() => { set(setLayers(index, (x) => [...x.filter((_, n) => n !== chosen), x[chosen!]])); onChoose(layers.length - 1); }}><ArrowUpToLine /></Button>
            <Button type="button" size="icon-xs" variant="ghost" aria-label="To the back" title="To the back" onClick={() => { set(setLayers(index, (x) => [x[chosen!], ...x.filter((_, n) => n !== chosen)])); onChoose(0); }}><ArrowDownToLine /></Button>
            <Button type="button" size="icon-xs" variant="ghost" aria-label="Take it out" title="Take it out" onClick={() => { set(setLayers(index, (x) => x.filter((_, n) => n !== chosen))); onChoose(null); }}><Trash2 /></Button>
          </div>
          {"size" in l && <Field label="Size of the letters"><Slider aria-label="Size of the letters" min={14} max={500} step={2} value={[l.size]} onValueChange={([x]) => set(setLayers(index, patch(chosen!, (o) => grow(o, x / (o as { size: number }).size))), `size-${chosen}`)} className="py-1.5" /></Field>}
          {[...new Set(colorsOf(l).map(six))].length > 0 && <Field label="Its colours"><div className="flex flex-wrap gap-2">{[...new Set(colorsOf(l).map(six))].slice(0, 6).map((c, i) => <Swatch key={i} color={c} label={`Colour ${i + 1}`} onChange={(to) => set(setLayers(index, patch(chosen!, (o) => recolor(o, c, to))), `color-${chosen}-${i}`)} />)}</div></Field>}
        </div>
      ) : <p className="text-[13px] text-muted-foreground">Tap anything on the picture to move, resize, recolour or remove it.</p>}
      <Field label="Colours of the whole design"><div className="flex flex-wrap gap-2">{top.map((c, i) => <Swatch key={i} color={c} label={`Colour ${i + 1} everywhere`} onChange={(to) => all(c, to)} />)}</div></Field>
      <Button type="button" size="sm" variant="outline" onClick={onAnew}><Sparkles /> Design it anew</Button>
    </>
  );
}
