"use client";
// Real photo uses the live scene's light and a private copy of the camera.
import * as React from "react";
import { Aperture, Check, Download, Loader2, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import type { Photo } from "@/components/plan3d/photo/photo";
import type { Lens } from "@/components/plan3d/photography";

export const LIGHTS = { Morning: 7.5, Noon: 12, Evening: 17.5, Lamps: 19 };
export interface PhotoSession {
  view: string | null;
  hour: number | null;
}
export type TakePhoto = (settings: { edge: number; rays: number; best: boolean; lens: Lens }) => Photo | null;
type Size = "hd" | "4k";
const SIZES = { hd: { edge: 1920, rays: 256 }, "4k": { edge: 3840, rays: 144 } };
const EMPTY = { done: 0, seen: false, rays: 0, failed: "" };
const selectStyle = "h-8 max-w-full cursor-pointer rounded-md border border-white/15 bg-neutral-800 px-2 text-white focus-visible:outline-2 focus-visible:outline-white";

export function RealPhoto({ take, session, inside, title, onHour, onClose }: {
  take: React.RefObject<TakePhoto | null>;
  session: PhotoSession;
  inside: boolean;
  title: string;
  onHour: (hour: number | null) => void;
  onClose: () => void;
}) {
  const [size, setSize] = React.useState<Size>("hd");
  const [best, setBest] = React.useState(false);
  const [lens, setLens] = React.useState<Lens>("view");
  const [bright, setBright] = React.useState(1);
  const [weak, setWeak] = React.useState(false);
  const [state, setState] = React.useState(EMPTY);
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

  React.useEffect(() => {
    let alive = true;
    let p: Photo | null = null;
    const start = async () => {
      try {
        const { edge, rays } = SIZES[size];
        p = take.current?.({ edge, rays: best ? rays * 3 : rays, best, lens }) ?? null;
        if (!p) throw new Error("The 3D view is not ready yet.");
        photo.current = p;
        setWeak(p.weak);
        p.brightness = level.current;
        if (!(await p.prepare())) {
          if (alive) setState({ ...EMPTY, failed: "There is nothing to photograph here." });
          return;
        }
        await p.run((picture, s) => {
          if (!alive) return;
          show(picture);
          setState({ ...s, seen: true, failed: "" });
        });
      } catch (e) {
        if (!alive) return;
        console.error(e);
        p?.dispose();
        photo.current = null;
        p = null;
        setState({ ...EMPTY, failed: "Unable to render this photo. Try HD at standard quality or use Save image." });
      }
    };
    // Let the scene apply the selected light before collecting its lamps.
    const timer = setTimeout(() => void start(), 120);
    return () => {
      alive = false;
      clearTimeout(timer);
      p?.dispose();
      photo.current = null;
    };
  }, [take, show, size, best, lens, session.hour]);

  React.useEffect(() => box.current?.focus(), []);

  const expose = async (v: number) => {
    setBright(v);
    level.current = v;
    const current = photo.current;
    if (!current) return;
    current.brightness = v;
    if (exposing.current || !state.seen) return;
    exposing.current = true;
    try {
      // Reuse the accumulated light. Discard any pending read from an old photo.
      while (photo.current === current) {
        const now = level.current;
        const p = await current.picture();
        if (photo.current !== current) break;
        if (p) {
          show(p);
          if (level.current === now) break;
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
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
      className="@container dark absolute inset-0 z-30 flex flex-col bg-neutral-950 text-white focus:outline-none"
    >
      <div className="relative min-h-0 flex-1">
        {session.view && !state.seen && (
          // eslint-disable-next-line @next/next/no-img-element -- a picture made here
          <img src={session.view} alt="" className="absolute inset-0 size-full object-contain opacity-60" />
        )}
        <canvas ref={canvas} hidden={!state.seen} role="img" aria-label="Photo of the view" className="absolute inset-0 size-full object-contain" />
        {!state.seen && !state.failed && (
          <p role="status" className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/75 px-4 py-2 text-sm">
            <Loader2 className="size-4 animate-spin" /> Measuring the light…
          </p>
        )}
        {state.failed && <p role="alert" className="absolute left-1/2 top-1/2 w-72 max-w-full -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/80 px-4 py-3 text-center text-sm">{state.failed}</p>}
        <Button variant="secondary" size="icon-sm" aria-label="Close the photo" onClick={onClose} className="absolute right-3 top-3">
          <X />
        </Button>
      </div>
      <div className="max-h-[50%] overflow-auto border-t border-white/10 bg-neutral-900 px-3 py-2.5 text-xs @2xl:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 text-white/75">
          <label className="flex items-center gap-2">
            Light
            <select className={selectStyle} value={session.hour ?? ""} onChange={(e) => {
              setState(EMPTY);
              onHour(e.target.value ? Number(e.target.value) : null);
            }}>
              <option value="">As shown</option>
              {Object.entries(LIGHTS).map(([name, hour]) => <option key={name} value={hour}>{name}</option>)}
            </select>
          </label>
          {inside && (
            <label className="flex items-center gap-2">
              Camera
              <select className={selectStyle} value={lens} onChange={(e) => {
                setState(EMPTY);
                setLens(e.target.value as Lens);
              }}>
                <option value="view">Current view</option>
                <option value="level">Straight verticals</option>
                <option value="natural">Level · 28 mm</option>
              </select>
            </label>
          )}
          <label className="flex items-center gap-2">
            <SlidersHorizontal className="size-3.5" /> Brightness
            <Slider aria-label="Brightness" className="w-24" min={0.5} max={1.8} step={0.05} value={[bright]} onValueChange={([v]) => void expose(v)} />
          </label>
          <div className="flex flex-wrap gap-2 @3xl:ml-auto">
            <Segmented<Size> aria-label="Photo size" value={size} onChange={(v) => { setState(EMPTY); setSize(v); }}
              options={[{ value: "hd", label: "HD" }, { value: "4k", label: "4K" }]} />
            <Segmented<"standard" | "best"> aria-label="Photo quality" value={best ? "best" : "standard"} onChange={(v) => { setState(EMPTY); setBest(v === "best"); }}
              options={[{ value: "standard", label: "Standard" }, { value: "best", label: "Best" }]} />
          </div>
        </div>
        <div className="mx-auto mt-2 flex max-w-6xl items-center gap-3 border-t border-white/10 pt-2">
          {ready ? <Check className="size-4 text-emerald-400" /> : <Aperture className="size-4 text-white/70" />}
          <div className="min-w-0 flex-1 space-y-1">
            <span>{state.failed ? "Render stopped" : ready ? "Photo is ready" : state.seen ? `Rendering · ${Math.floor(state.done * 100)}%` : "Preparing"}</span>
            {state.seen && <span className="ml-2 hidden text-white/60 @lg:inline">{state.rays} samples</span>}
            {!ready && !state.failed && <Progress value={state.done * 100} className="h-1 max-w-60 bg-white/15" />}
          </div>
          {!ready && !state.failed && (best || weak) && <p className="max-w-[35%] text-[11px] text-white/60">{best ? "Best takes longer for smoother light." : "Rendering at a speed suited to your device."}</p>}
          <Button size="sm" disabled={!state.seen} onClick={save} title={ready ? undefined : "Save the current preview while rendering continues"}>
            <Download /> Save photo
          </Button>
        </div>
      </div>
    </div>
  );
}
