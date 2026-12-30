"use client";
// Small parts shared by the sections of the trends page.
import * as React from "react";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { countryOf } from "@/lib/trends/countries";
import { signed } from "@/lib/trends/heat";
import { materialName } from "@/lib/trends/spec";
import type { TrendDesign } from "@/lib/trends/types";

const WIDTHS = [640, 1280, 1920] as const;
export const pictureOf = (id: string, w: (typeof WIDTHS)[number]) => `/trends/${id}-${w}.webp`;

export function Picture({ design, sizes, className, eager }: { design: Pick<TrendDesign, "id" | "name" | "about">; sizes: string; className?: string; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- made in three widths beforehand
    <img src={pictureOf(design.id, 1280)} srcSet={WIDTHS.map((w) => `${pictureOf(design.id, w)} ${w}w`).join(", ")} sizes={sizes} alt={`${design.name}: ${design.about}`} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" draggable={false} className={cn("size-full object-cover", className)} />
  );
}

/** Colour maps only carry the pattern, so the chosen colour shines through. */
const PATTERN = new Set(["walnut", "oak", "teak", "herringbone", "planks", "marble_white", "marble_beige", "marble_black", "travertine", "granite", "texture_paint", "brick", "stone", "wallpaper", "stone_sheet", "grasscloth", "linen", "weave", "boucle", "velvet", "leather", "rug"]);
/** Floors drawn in code are drawn once more, small, for their sample. */
const samples = new Map<string, Promise<{ url: string; metres: number }>>();
function useSample(material: string, color: string) {
  const key = `${material}|${color}`;
  const [got, setGot] = React.useState<{ key: string; url: string; metres: number } | null>(null);
  React.useEffect(() => {
    if (!DRAWN.has(material)) return;
    let on = true;
    let p = samples.get(key);
    if (!p) {
      p = import("@/components/plan3d/floor-patterns").then((m) => {
        const c = document.createElement("canvas");
        c.width = c.height = 512;
        c.getContext("2d")!.drawImage(m.floorCanvas(material, color).ink, 0, 0, 512, 512);
        return { url: c.toDataURL("image/webp", 0.85), metres: m.patternMetres(material) };
      });
      samples.set(key, p);
    }
    void p.then((s) => on && setGot({ key, ...s }));
    return () => {
      on = false;
    };
  }, [key, material, color]);
  return got?.key === key ? got : null;
}
const DRAWN = new Set(["terrazzo", "checker", "pattern_tile", "terracotta", "kota", "microcement", "hexagon", "matte_tile", "pavers", "cobble", "grass_pavers"]);

export function Texture({ material, color, className, style, scale = 1 }: { material: string; color: string; className?: string; style?: React.CSSProperties; scale?: number }) {
  const sample = useSample(material, color);
  const look: React.CSSProperties = sample
    ? { backgroundImage: `url(${sample.url})`, backgroundSize: `${230 * scale * sample.metres ** 0.5}px` }
    : PATTERN.has(material)
    ? { backgroundColor: color, backgroundImage: `url(/trends/m/${material}.webp)`, backgroundSize: `${220 * scale}px`, backgroundBlendMode: "multiply", filter: "brightness(1.45)" }
    : material === "metal"
      ? { backgroundImage: `linear-gradient(115deg, color-mix(in oklab, ${color} 70%, black), ${color} 28%, color-mix(in oklab, ${color} 45%, white) 46%, ${color} 62%, color-mix(in oklab, ${color} 72%, black))` }
      : material === "tile"
        ? { backgroundColor: `color-mix(in oklab, ${color} 78%, white)`, backgroundImage: `linear-gradient(120deg, rgb(255 255 255 / .38), transparent 45%), linear-gradient(color-mix(in oklab, ${color} 92%, black), ${color})`, backgroundSize: `${30 * scale}px ${30 * scale}px, ${30 * scale}px ${30 * scale}px`, backgroundClip: "border-box", maskImage: `linear-gradient(#000 calc(100% - 1.5px), transparent 0), linear-gradient(90deg, #000 calc(100% - 1.5px), transparent 0)`, maskSize: `${30 * scale}px ${30 * scale}px`, maskComposite: "intersect" }
        : material === "gloss" || material === "quartz" || material === "vitrified"
          ? { backgroundImage: `linear-gradient(130deg, color-mix(in oklab, ${color} 60%, white), ${color} 40%, color-mix(in oklab, ${color} 92%, black))` }
          : { backgroundColor: color };
  return (
    <span aria-hidden className={cn("block overflow-hidden", className)} style={{ backgroundColor: material === "tile" ? `color-mix(in oklab, ${color} 55%, white)` : undefined, ...style }}>
      <span className="block size-full" style={look} />
    </span>
  );
}

export function copyColour(c: string) {
  navigator.clipboard?.writeText(c.toUpperCase()).then(
    () => toast.success(`${c.toUpperCase()} copied`),
    () => toast.info(c.toUpperCase()),
  );
}

/** Colours side by side; the one you point at opens up and shows its code. Click copies it. */
export function Ribbon({ colours, className, label = true }: { colours: string[]; className?: string; label?: boolean }) {
  return (
    <span className={cn("flex h-10 overflow-hidden", className)}>
      {colours.map((c, i) => (
        <button key={`${c}${i}`} type="button" onClick={(e) => (e.stopPropagation(), copyColour(c))} aria-label={`Copy colour ${c.toUpperCase()}`} className="group/c relative min-w-0 flex-1 transition-[flex-grow] duration-300 ease-out hover:grow-[2.4] focus-visible:z-10 focus-visible:grow-[2.4] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white" style={{ backgroundColor: c }}>
          {label && <span className="absolute inset-x-0 bottom-1.5 text-center font-mono text-[10px] uppercase text-white opacity-0 mix-blend-difference transition-opacity duration-200 group-hover/c:opacity-100 group-focus-visible/c:opacity-100">{c}</span>}
        </button>
      ))}
    </span>
  );
}

export function Change({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={cn("text-muted-foreground", className)} title="Too few articles to compare">new</span>;
  return <span className={cn("tabular-nums font-medium", value > 0 ? "text-success" : "text-muted-foreground", className)}>{signed(value)}</span>;
}

/** Share over the time shown, oldest first. */
export function Spark({ line, className }: { line: (number | null)[]; className?: string }) {
  const known = line.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  if (known.length < 3) return <svg viewBox="0 0 64 20" aria-hidden className={className} />;
  const top = Math.max(...known.map((k) => k.v), 0.1);
  const pts = known.map((k) => [2 + (k.i / (line.length - 1)) * 58, 18 - (k.v / top) * 15] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const end = pts[pts.length - 1];
  return (
    <svg viewBox="0 0 64 20" aria-hidden className={className}>
      <motion.path d={d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, ease: "easeOut" }} />
      <circle cx={end[0]} cy={end[1]} r={2.2} fill="currentColor" />
    </svg>
  );
}

export function From({ code, className }: { code: string; className?: string }) {
  const c = countryOf(code);
  return <span className={cn("whitespace-nowrap", className)}>{c.city}, {c.name}</span>;
}

export function Save({ on, toggle, name, className }: { on: boolean; toggle: () => void; name: string; className?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from saved` : `Save ${name}`} onClick={(e) => (e.stopPropagation(), toggle())} className={cn("flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white active:scale-90", className)}>
      <Heart className={cn("size-4 transition", on && "fill-brand text-brand")} />
    </button>
  );
}

export function Section({ id, title, text, aside, children, className }: { id: string; title: string; text?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("scroll-mt-20 space-y-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="max-w-2xl space-y-1.5">
          <h2 id={`${id}-title`} className="font-display text-2xl font-semibold tracking-tight text-balance sm:text-[2rem] sm:leading-tight">{title}</h2>
          {text && <p className="text-sm text-muted-foreground sm:text-base">{text}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const finishName = materialName;
