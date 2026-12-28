"use client";
// "Real photo": the view on screen, calculated the way light really travels.
// Lies over the 3D view, so it also works in full screen.
import * as React from "react";
import { Aperture, Check, Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import type { Photo } from "@/components/plan3d/photo/photo";

export type TakePhoto = (width: number, rays: number) => Photo | null;
type Size = "hd" | "4k";
const SIZES: Record<Size, { width: number; rays: number }> = { hd: { width: 1920, rays: 256 }, "4k": { width: 3840, rays: 144 } };

export function RealPhoto({ take, view, title, onClose }: { take: TakePhoto; /** The live picture, shown until the first rays are in. */ view: string | null; title: string; onClose: () => void }) {
  const [size, setSize] = React.useState<Size>("hd");
  const [bright, setBright] = React.useState(1);
  const [weak, setWeak] = React.useState(false);
  const [state, setState] = React.useState<{ done: number; seen: boolean; failed?: string }>({ done: 0, seen: false });
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const photo = React.useRef<Photo | null>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const level = React.useRef(1);
  const exposing = React.useRef(false);

  const show = React.useCallback((p: ImageData) => {
    const c = canvas.current;
    if (!c) return;
    if (c.width !== p.width || c.height !== p.height) [c.width, c.height] = [p.width, p.height];
    c.getContext("2d")?.putImageData(p, 0, 0);
  }, []);

  const start = React.useEffectEvent(async (kind: Size, on: { alive: boolean }) => {
    let p: Photo | null = null;
    try {
      p = take(SIZES[kind].width, SIZES[kind].rays);
      if (!p) throw new Error("The 3D view is not ready yet.");
      photo.current = p;
      setWeak(p.weak);
      p.brightness = level.current;
      if (!(await p.prepare())) {
        if (on.alive) setState({ done: 0, seen: false, failed: "There is nothing to photograph here." });
        return;
      }
      await p.run((picture, s) => {
        if (!on.alive) return;
        show(picture);
        setState({ done: s.done, seen: true });
      });
    } catch (e) {
      console.error(e);
      if (on.alive) setState({ done: 0, seen: false, failed: "This graphics card could not make the photo. Try the smaller size, or use Save image." });
    }
  });

  React.useEffect(() => {
    const on = { alive: true };
    const t = setTimeout(() => void start(size, on), 60); // first let the page show itself
    return () => {
      on.alive = false;
      clearTimeout(t);
      photo.current?.dispose();
      photo.current = null;
    };
  }, [size]);

  React.useEffect(() => box.current?.focus(), []);

  const expose = async (v: number) => {
    setBright(v);
    level.current = v;
    if (!photo.current) return;
    photo.current.brightness = v;
    // one at a time; the last position of the slider always counts
    if (exposing.current) return;
    exposing.current = true;
    try {
      for (let done = NaN; done !== level.current && photo.current; ) {
        const now = level.current;
        const p = await photo.current.picture();
        if (p) {
          show(p);
          done = now;
        } else await new Promise((r) => setTimeout(r, 80));
      }
    } finally {
      exposing.current = false;
    }
  };

  const save = () =>
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${title.replace(/[^\w-]+/g, "_") || "design"}_photo.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, "image/png");

  const ready = state.done >= 1;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Real photo"
      tabIndex={-1}
      // the keys that walk through the house must not work behind the photo
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
      className="absolute inset-0 z-30 flex flex-col bg-neutral-950 text-white focus:outline-none"
    >
      <div className="relative min-h-0 flex-1">
        {view && !state.seen && (
          // eslint-disable-next-line @next/next/no-img-element -- a picture made here
          <img src={view} alt="" className="absolute inset-0 size-full object-contain opacity-60" />
        )}
        <canvas ref={canvas} role="img" aria-label="Photo of the view" className="absolute inset-0 size-full object-contain" />
        {!state.seen && !state.failed && (
          <p role="status" className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm">
            <Loader2 className="size-4 animate-spin" /> Measuring the light…
          </p>
        )}
        {state.failed && <p role="alert" className="absolute left-1/2 top-1/2 max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/80 px-4 py-3 text-center text-sm">{state.failed}</p>}
        <Button variant="secondary" size="icon-sm" aria-label="Close the photo" onClick={onClose} className="absolute right-3 top-3">
          <X />
        </Button>
      </div>
      <div className="dark flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 bg-neutral-900 px-4 py-2.5 text-xs">
        <div className="flex min-w-52 flex-1 items-center gap-3">
          {ready ? <Check className="size-4 text-emerald-400" /> : <Aperture className="size-4 text-white/70" />}
          <span className="whitespace-nowrap">{ready ? "Photo is ready" : state.seen ? `Getting finer… ${Math.round(state.done * 100)}%` : "Preparing"}</span>
          <Progress value={state.done * 100} className="max-w-56 bg-white/15" />
          {weak && !ready && state.seen && <span className="text-white/60" title="In Windows: Settings, Display, Graphics. Choose your browser and set it to High performance.">Your browser uses the small graphics chip, so this takes longer.</span>}
        </div>
        <label className="flex items-center gap-2 text-white/80">
          Brightness
          <Slider aria-label="Brightness" className="w-28" min={0.5} max={1.8} step={0.05} value={[bright]} onValueChange={([v]) => void expose(v)} />
        </label>
        <Segmented<Size>
          aria-label="Photo size"
          value={size}
          onChange={(v) => {
            setState({ done: 0, seen: false });
            setSize(v);
          }}
          options={[
            { value: "hd", label: "HD" },
            { value: "4k", label: "4K" },
          ]}
          className="text-foreground"
        />
        <Button size="sm" className="h-8" disabled={!state.seen} onClick={save} title={ready ? undefined : "You can save it already; it still gets finer"}>
          <Download /> Save photo
        </Button>
      </div>
    </div>
  );
}
