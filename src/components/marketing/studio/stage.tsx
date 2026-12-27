"use client";
import * as React from "react";
import { LoaderCircle, Pause, Play } from "lucide-react";
import { studio } from "@/lib/studio/api";
import { type Assets, drawScene } from "@/lib/studio/draw";
import { type Sounds, drawFrame, timing, voicesOf } from "@/lib/studio/film";
import { decode, mix } from "@/lib/studio/sound";
import { type Brand, type Design, SIZE } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface View { design: Design; assets: Assets; brand: Brand }

/** A page of the design, drawn as it will be posted. `px`: width in dots of the picture on the screen. */
export function Stage({ design, index, assets, brand, px, className, label }: View & { index: number; px: number; className?: string; label?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [w, h] = SIZE[design.format];
  React.useEffect(() => {
    const c = ref.current!, k = (px * Math.min(2, window.devicePixelRatio || 1)) / w;
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawScene(ctx, { design, index, assets, brand });
  }, [design, index, assets, brand, px, w, h]);
  return <canvas ref={ref} role="img" aria-label={label ?? (design.alt || design.title)} className={cn("block w-full", className)} style={{ aspectRatio: `${w} / ${h}` }} />;
}

/** Pages whose words do not fit, looked at when typing stops. */
export function useTooLong({ design, assets, brand }: View): number[] {
  const [list, setList] = React.useState<number[]>([]);
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const [w, h] = SIZE[design.format], c = Object.assign(document.createElement("canvas"), { width: w / 10, height: h / 10 }), ctx = c.getContext("2d")!;
      ctx.scale(0.1, 0.1);
      const bad = design.scenes.flatMap((_, i) => (drawScene(ctx, { design, index: i, assets, brand }) ? [] : [i]));
      setList((o) => (o.join() === bad.join() ? o : bad));
    }, 350);
    return () => window.clearTimeout(t);
  }, [design, assets, brand]);
  return list;
}

const heard = new Map<string, AudioBuffer>();
export async function loadSounds(d: Design): Promise<Sounds> {
  await Promise.all(d.scenes.map(async (s) => { if (s.spoken && !heard.has(s.spoken.id)) heard.set(s.spoken.id, await decode(await studio.file(s.spoken.id))); }));
  return new Map(heard);
}
export function useSounds(d: Design): Sounds {
  const [all, setAll] = React.useState<Sounds>(() => new Map(heard));
  const ids = d.scenes.map((s) => s.spoken?.id ?? "").join();
  React.useEffect(() => {
    let on = true;
    void loadSounds(d).then((s) => on && setAll(s), () => {});
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return all;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The video as it will be: same pictures, same sound. */
export function Player({ design, assets, brand, sounds, index, onIndex, px, className }: View & { sounds: Sounds; index: number; onIndex: (i: number) => void; px: number; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null), bar = React.useRef<HTMLInputElement>(null), text = React.useRef<HTMLSpanElement>(null);
  const spare = React.useRef<HTMLCanvasElement | null>(null), at = React.useRef(0), sent = React.useRef(index);
  const [playing, setPlaying] = React.useState(false), [waiting, setWaiting] = React.useState(false);
  const time = React.useMemo(() => timing(design, sounds), [design, sounds]);
  const [w, h] = SIZE[design.format];
  const live = React.useRef({ design, assets, brand, time, onIndex });
  React.useEffect(() => { live.current = { design, assets, brand, time, onIndex }; });

  const show = React.useCallback((t: number) => {
    at.current = t;
    if (bar.current) bar.current.value = String(t);
    if (text.current) text.current.textContent = `${clock(t)} / ${clock(live.current.time.total)}`;
  }, []);
  const size = React.useCallback(() => {
    const c = ref.current!, k = (px * Math.min(2, window.devicePixelRatio || 1)) / w;
    if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    if (!spare.current) spare.current = document.createElement("canvas");
    if (spare.current.width !== c.width || spare.current.height !== c.height) { spare.current.width = c.width; spare.current.height = c.height; }
    const ctx = c.getContext("2d")!;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return ctx;
  }, [px, w, h]);

  // standing still: the chosen scene with all its words
  React.useEffect(() => {
    if (playing) return;
    drawScene(size(), { design, index, assets, brand });
    if (sent.current !== index || at.current === 0) { sent.current = index; show(time.starts[index] ?? 0); }
  }, [playing, design, index, assets, brand, size, show, time]);

  // the music is made before anybody presses play
  React.useEffect(() => {
    const t = window.setTimeout(() => void mix(design.music, voicesOf(design, sounds, time.starts), time.total).catch(() => {}), 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design.music, sounds, time.total]);

  React.useEffect(() => {
    if (!playing) return;
    let on = true, frame = 0;
    const audio = new AudioContext();
    const clips = () => live.current.design.scenes.map((s) => (s.clip ? live.current.assets.photos.get(s.clip.media) : null)).filter((v): v is HTMLVideoElement => v instanceof HTMLVideoElement);
    void (async () => {
      const { design: d, time: tt } = live.current;
      setWaiting(true);
      const sound = await mix(d.music, voicesOf(d, sounds, tt.starts), tt.total).catch(() => null);
      // a computer without working sound still shows the picture
      await Promise.race([audio.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);
      if (!on) return;
      setWaiting(false);
      const heard = audio.state === "running", now = () => (heard ? audio.currentTime : performance.now() / 1000);
      const from = at.current >= tt.total - 0.1 ? 0 : at.current, begin = now() + 0.05;
      if (sound) { const s = audio.createBufferSource(); s.buffer = sound; s.connect(audio.destination); s.start(begin, from); }
      const step = () => {
        if (!on) return;
        const { design: d, assets: a, brand: b, time: tm } = live.current, t = Math.max(from, from + now() - begin);
        if (t >= tm.total) { show(0); sent.current = 0; live.current.onIndex(0); setPlaying(false); return; }
        const i = drawFrame(size(), d, a, b, tm, t, spare.current!);
        d.scenes.forEach((s, k) => {
          const v = s.clip && a.photos.get(s.clip.media);
          if (!(v instanceof HTMLVideoElement)) return;
          const inside = t - tm.starts[k];
          if (k === i && v.paused && inside < v.duration - 0.1) { v.currentTime = Math.max(0, inside); void v.play().catch(() => {}); }
          if (k !== i && k !== i - 1 && !v.paused) v.pause();
        });
        show(t);
        if (i !== sent.current) { sent.current = i; live.current.onIndex(i); }
        frame = requestAnimationFrame(step);
      };
      step();
    })();
    return () => { on = false; setWaiting(false); cancelAnimationFrame(frame); clips().forEach((v) => v.pause()); void audio.close(); };
    // a change of the sound or the length needs a new start
  }, [playing, sounds, design.music, time.total, show, size]);

  const seek = (t: number) => {
    setPlaying(false);
    show(t);
    let i = 0;
    while (i < design.scenes.length - 1 && t >= time.starts[i + 1]) i++;
    sent.current = i;
    onIndex(i);
  };
  return (
    <div className={cn("overflow-hidden rounded-xl bg-black", className)}>
      <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"} className="group relative block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <canvas ref={ref} className="block w-full" style={{ aspectRatio: `${w} / ${h}` }} />
        {waiting && <span role="status" className="absolute inset-x-0 bottom-6 flex justify-center"><span className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white"><LoaderCircle className="size-3.5 animate-spin" /> Preparing the music</span></span>}
        {!playing && <span className="absolute inset-0 flex items-center justify-center"><span className="flex size-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition group-hover:scale-105"><Play className="ml-1 size-7 fill-current" /></span></span>}
      </button>
      <div className="flex items-center gap-2 px-2 py-1.5 text-white">
        <Button size="icon-xs" variant="ghost" className="text-white hover:bg-white/15" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</Button>
        <input ref={bar} type="range" min={0} max={time.total} step={0.05} defaultValue={0} aria-label="Place in the video" onChange={(e) => seek(Number(e.target.value))} className="h-1 min-w-0 flex-1 accent-white" />
        <span ref={text} className="tabular text-[11px] text-white/80">0:00 / {clock(time.total)}</span>
      </div>
    </div>
  );
}
