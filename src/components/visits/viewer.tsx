"use client";
// The home on the screen and everything that lies over it: used by the
// visitor's page and by the company's desk.
import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, DoorOpen, Loader2, MapPin, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { clock } from "@/lib/visits/look";
import type { Room, ScanResult, Spot } from "@/lib/visits/types";
import type { Engine, Now, Piece } from "./engine";

export const IDLE: Now = { ready: false, loading: 0, veil: true, piece: 0, mode: "walk", playing: false, speed: 1, t: 0, room: null, x: 0, z: 0, yaw: 0, pitch: 0, moving: false, unseen: false, door: null, led: false, error: false };
const none = () => () => {};
const idle = () => IDLE;

export function piecesOf(scans: { id: string; result: ScanResult | null }[], file: (scan: string, name: string, v: string) => string): Piece[] {
  return scans.flatMap((s) => (s.result ? s.result.parts.map((r, part) => ({ scan: s.id, part, url: file(s.id, r.file, s.result!.v), file: (name: string) => file(s.id, name, s.result!.v), r })) : []));
}

/** Starts the 3D view on a canvas. `pieces` must stay the same object while the home is the same. */
export function useEngine(pieces: Piece[], rooms: Room[], start: Spot | null) {
  const [canvas, setCanvas] = React.useState<HTMLCanvasElement | null>(null);
  const [engine, setEngine] = React.useState<Engine | null>(null);
  const [broken, setBroken] = React.useState(false);
  const first = React.useRef({ rooms, start });
  React.useEffect(() => {
    if (!canvas || !pieces.length) return;
    let e: Engine | null = null, gone = false;
    import("./engine").then(({ Engine }) => {
      if (gone) return;
      e = new Engine(canvas, pieces, first.current.rooms, first.current.start);
      setEngine(e);
      // for the tests
      (window as unknown as { visit?: Engine }).visit = e;
    }).catch(() => !gone && setBroken(true));
    return () => { gone = true; e?.dispose(); setEngine(null); };
  }, [canvas, pieces]);
  React.useEffect(() => { engine?.named(rooms); }, [engine, rooms]);
  const now = React.useSyncExternalStore(engine?.subscribe ?? none, engine?.snapshot ?? idle, idle);
  return { setCanvas, engine, now, broken };
}

const GLASS = "border border-white/15 bg-black/55 text-white shadow-lg backdrop-blur-md";
export const glass = GLASS;

/** The canvas with the cover that hides a change of place. */
export function Stage({ setCanvas, now, broken, engine, children, picking }: { setCanvas: (c: HTMLCanvasElement | null) => void; now: Now; broken: boolean; engine: Engine | null; children?: React.ReactNode; picking?: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#15181b] text-white">
      <canvas ref={setCanvas} aria-label="The home in 3D. Drag to look around, touch the floor to walk." className={cn("absolute inset-0 size-full touch-none outline-none", picking ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")} />
      <div className={cn("pointer-events-none absolute inset-0 bg-[#15181b] transition-opacity duration-300", now.veil ? "opacity-100" : "opacity-0")} />
      {now.veil && now.ready && !now.error && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="flex items-center gap-2 text-sm text-white/80"><Loader2 className="size-4 animate-spin" /> {now.loading !== null ? `Getting the next part of the home, ${Math.round(now.loading * 100)}%` : "One moment"}</span></div>
      )}
      {(now.error || broken) && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#15181b] p-6 text-center">
          <div className="max-w-sm space-y-3"><p className="text-lg font-semibold">The 3D view could not be shown</p><p className="text-sm text-white/75">Check your internet connection. On an old phone or browser, please try a newer one, or watch the video instead.</p><button type="button" onClick={() => (engine ? engine.retry() : location.reload())} className="h-10 rounded-lg bg-white px-5 text-sm font-semibold text-black">Try again</button></div>
        </div>
      )}
      {children}
    </div>
  );
}

/** Hold to walk or turn: for hands without a keyboard. */
export function Arrows({ engine, className }: { engine: Engine | null; className?: string }) {
  const hold = (k: "ahead" | "turn", v: number) => {
    const on = (e: React.PointerEvent | React.KeyboardEvent) => { if (!engine) return; if ("pointerId" in e) e.currentTarget.setPointerCapture(e.pointerId); if (engine.now.mode === "tour") engine.walk(); engine.push[k] = v; engine.awake(); };
    const off = () => { if (engine) engine.push[k] = 0; };
    return { onPointerDown: on, onPointerUp: off, onPointerCancel: off, onBlur: off, onContextMenu: (e: React.MouseEvent) => e.preventDefault(), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); on(e); } }, onKeyUp: off };
  };
  const b = "grid size-11 touch-none select-none place-items-center rounded-lg bg-white/12 transition hover:bg-white/25 active:bg-white/40 [&_svg]:size-5";
  return (
    <div className={cn("grid grid-cols-3 gap-1 rounded-2xl p-1.5", GLASS, className)} role="group" aria-label="Walk with buttons">
      <button type="button" aria-label="Turn left" className={b} {...hold("turn", 1)}><RotateCcw /></button>
      <button type="button" aria-label="Walk ahead" className={b} {...hold("ahead", 1)}><ArrowUp /></button>
      <button type="button" aria-label="Turn right" className={b} {...hold("turn", -1)}><RotateCw /></button>
      <span className="col-start-2"><button type="button" aria-label="Walk back" className={b} {...hold("ahead", -1)}><ArrowDown /></button></span>
    </div>
  );
}

/** The home from above, with the way that was filmed and where you stand. */
export function PlanMap({ engine, now, rooms, guest, folded, className }: { engine: Engine | null; now: Now; rooms: Room[]; guest?: Spot | null; folded?: boolean; className?: string }) {
  const [open, setOpen] = React.useState(!folded);
  const map = engine?.maps.get(now.piece), way = engine?.ways[now.piece], piece = engine?.pieces[now.piece];
  const room = rooms.find((r) => r.id === now.room);
  if (!open || !engine || !way || !piece) return (
    <button type="button" onClick={() => setOpen(true)} className={cn("flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium", GLASS, className)}><MapPin className="size-4" /> Map</button>
  );
  const b = way.bounds(), size = map?.size ?? Math.max(b.x1 - b.x0, b.z1 - b.z0) + 3, x0 = map?.x0 ?? b.x0 - 1.5, z0 = map?.z0 ?? b.z0 - 1.5, u = size / 100;
  const line = way.steps.map((s, i) => `${i && way.steps[i - 1].shot === s.shot ? "L" : "M"}${s.x.toFixed(2)} ${s.z.toFixed(2)}`).join("");
  const cone = (yaw: number, x: number, z: number, r: number) => { const p = (a: number) => `${x - Math.sin(yaw + a) * r} ${z - Math.cos(yaw + a) * r}`; return `M${x} ${z}L${p(0.5)}A${r} ${r} 0 0 1 ${p(-0.5)}Z`; };
  return (
    <div className={cn("w-52 overflow-hidden rounded-2xl max-sm:w-40", GLASS, className)}>
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium"><MapPin className="size-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate">{room?.name ?? "Map"}</span><button type="button" aria-label="Fold the map" onClick={() => setOpen(false)} className="rounded p-0.5 hover:bg-white/20"><ChevronDown className="size-4" /></button></div>
      <svg viewBox={`${x0} ${z0} ${size} ${size}`} role="img" aria-label="Map of the home. Touch it to go there." className="block aspect-square w-full cursor-pointer bg-black/40"
        onClick={(e) => { const m = e.currentTarget.getScreenCTM(); if (!m) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), n = way.nearest(p.x, p.y), s = way.at(n.t); engine.spot({ scan: piece.scan, part: piece.part, p: [n.x, n.y, n.z], yaw: s.yaw, pitch: 0 }); }}>
        {map && <image href={map.url} x={map.x0} y={map.z0} width={map.size} height={map.size} />}
        {!map && <path d={line} fill="none" stroke="white" strokeOpacity={0.13} strokeWidth={1.1} strokeLinejoin="round" strokeLinecap="round" />}
        <path d={line} fill="none" stroke="white" strokeOpacity={0.45} strokeWidth={u * 0.8} strokeLinejoin="round" strokeDasharray={`${u * 1.6} ${u * 1.8}`} />
        {rooms.filter((r) => r.scan === piece.scan && r.part === piece.part).map((r) => { const s = way.at(r.best); return <circle key={r.id} cx={s.x} cy={s.z} r={u * 1.7} fill={r.id === now.room ? "var(--accent-c)" : "white"} stroke="#14181c" strokeWidth={u * 0.5}><title>{r.name}</title></circle>; })}
        {guest && guest.scan === piece.scan && guest.part === piece.part && <g><path d={cone(guest.yaw, guest.p[0], guest.p[2], u * 13)} fill="#4aa8ff" fillOpacity={0.5} /><circle cx={guest.p[0]} cy={guest.p[2]} r={u * 2.6} fill="#4aa8ff" stroke="white" strokeWidth={u * 0.7} /></g>}
        {now.mode !== "above" && <g><path d={cone(now.yaw, now.x, now.z, u * 15)} fill="var(--accent-c)" fillOpacity={0.55} /><circle cx={now.x} cy={now.z} r={u * 2.8} fill="var(--accent-c)" stroke="#14181c" strokeWidth={u * 0.8} /></g>}
      </svg>
    </div>
  );
}

/** All rooms with their pictures: a touch goes there. */
export function RoomStrip({ rooms, now, engine, picture, liked, className }: { rooms: Room[]; now: Now; engine: Engine | null; picture: (r: Room) => string | null; liked?: Set<string>; className?: string }) {
  const row = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const box = row.current, c = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && c) box.scrollTo({ left: c.offsetLeft - (box.clientWidth - c.clientWidth) / 2, behavior: "smooth" });
  }, [now.room]);
  return (
    <nav aria-label="Go to a room" className={cn("flex min-w-0 max-w-full items-center gap-1 rounded-2xl p-1.5", GLASS, className)}>
      <span className="shrink-0 px-2 text-xs font-medium text-white/80 max-sm:hidden">Go to</span>
      <div ref={row} className="relative flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]" onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}>
        {rooms.map((r) => {
          const on = r.id === now.room, src = picture(r);
          return (
            <button key={r.id} type="button" aria-current={on || undefined} onClick={() => engine?.room(r.id)}
              className={cn("group relative h-14 w-24 shrink-0 overflow-hidden rounded-xl text-left ring-2 ring-inset transition max-sm:h-12 max-sm:w-20", on ? "ring-[var(--accent-c)]" : "ring-white/10 hover:ring-white/60")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src && <img src={src} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-110" />}
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/85 to-transparent px-1.5 pb-1 pt-4 text-[11px] font-semibold leading-tight">{liked?.has(r.id) ? "♥ " : ""}{r.name}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** The bar of the guided tour: play, speed and the rooms along the film. */
export function TourBar({ engine, now, rooms, className }: { engine: Engine | null; now: Now; rooms: Room[]; className?: string }) {
  if (!engine) return null;
  const ways = engine.ways, lens = ways.map((w) => w.to - w.from), all = lens.reduce((a, b) => a + b, 0) || 1;
  const before = (i: number) => lens.slice(0, i).reduce((a, b) => a + b, 0);
  const at = before(now.piece) + Math.max(0, Math.min(lens[now.piece] ?? 0, now.t - (ways[now.piece]?.from ?? 0)));
  const go = (x: number) => { let s = Math.max(0, Math.min(all - 0.01, x)); for (let i = 0; i < lens.length; i++) { if (s < lens[i] || i === lens.length - 1) return engine.seek(i, ways[i].from + s); s -= lens[i]; } };
  const cuts = rooms.map((r) => { const i = engine.pieces.findIndex((p) => p.scan === r.scan && p.part === r.part); return i < 0 ? null : { r, x: before(i) + Math.max(0, r.from - ways[i].from) }; }).filter((x) => x !== null);
  return (
    <div className={cn("flex w-full items-center gap-2 rounded-2xl p-1.5 pr-3", GLASS, className)}>
      <button type="button" onClick={() => engine.play()} aria-label={now.playing ? "Pause the tour" : "Play the tour"} className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-c)] text-[var(--on-accent)] transition hover:brightness-110">{now.playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}</button>
      <div className="relative min-w-0 flex-1">
        <input type="range" aria-label="Place in the tour" min={0} max={all} step={0.1} value={at} onChange={(e) => go(Number(e.target.value))} className="tour-line block w-full" style={{ "--k": `${(at / all) * 100}%` } as React.CSSProperties} />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2">{cuts.map(({ r, x }) => x > 0.5 && <span key={r.id} className="absolute h-full w-0.5 bg-black/70" style={{ left: `${(x / all) * 100}%` }} />)}</div>
      </div>
      <span className="tabular shrink-0 text-xs text-white/80">{clock(at)} / {clock(all)}</span>
      <button type="button" onClick={() => engine.speed(now.speed >= 2 ? 1 : now.speed + 0.5)} aria-label="Speed of the tour" className="tabular h-8 w-11 shrink-0 rounded-lg bg-white/12 text-xs font-semibold hover:bg-white/25">{now.speed}×</button>
    </div>
  );
}

/** Where one filmed part ends and the next begins. */
export function DoorButton({ engine, now, rooms }: { engine: Engine | null; now: Now; rooms: Room[] }) {
  if (!engine || now.door === null || now.veil || now.mode !== "walk") return null;
  const i = now.door, p = engine.pieces[i], there = rooms.filter((r) => r.scan === p.scan && r.part === p.part), r = i > now.piece ? there[0] : there[there.length - 1];
  return <button type="button" onClick={() => engine.through(i)} className="flex h-11 items-center gap-2 rounded-full bg-[var(--accent-c)] px-5 text-sm font-semibold text-[var(--on-accent)] shadow-xl transition hover:brightness-110">{i > now.piece ? <DoorOpen className="size-4" /> : <ArrowLeft className="size-4" />} {i > now.piece ? "Go on" : "Back"}{r ? ` to ${r.name}` : ""}{i > now.piece && <ArrowRight className="size-4" />}</button>;
}

/** Stays on a point of the home while the view moves. */
export function Pinned({ engine, piece, at, reach, children, className }: { engine: Engine | null; piece: number; at: [number, number, number]; reach?: number; children: React.ReactNode; className?: string }) {
  const box = React.useRef<HTMLDivElement>(null), [x, y, z] = at;
  React.useEffect(() => (engine && box.current ? engine.mark(box.current, piece, [x, y, z], reach) : undefined), [engine, piece, x, y, z, reach]);
  return <div ref={box} className={cn("invisible absolute left-0 top-0 will-change-transform", className)}><div className="absolute -translate-x-1/2 -translate-y-1/2">{children}</div></div>;
}

/** Every room as a large picture of the film: a touch goes in. */
export function AllRooms({ engine, now, rooms, picture, liked, className }: { engine: Engine | null; now: Now; rooms: Room[]; picture: (r: Room, large?: boolean) => string | null; liked?: Set<string>; className?: string }) {
  if (!engine?.real || now.mode !== "above" || now.veil) return null;
  return (
    <div className={cn("absolute inset-0 z-[5] overflow-y-auto overscroll-contain bg-[#101316]/90 px-4 pb-44 pt-20 backdrop-blur-xl [scrollbar-width:thin] sm:px-8", className)}>
      <div className="mx-auto max-w-6xl">
        <h2 className="visit-in text-2xl font-semibold tracking-tight sm:text-3xl">All rooms</h2>
        <p className="visit-in mt-1 text-sm text-white/75">Touch a room to stand in it.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {rooms.map((r, i) => {
            const src = picture(r, true);
            return (
              <button key={r.id} type="button" onClick={() => engine.room(r.id)} style={{ animationDelay: `${Math.min(i, 9) * 45}ms`, animationFillMode: "backwards" }}
                className={cn("visit-in group @container relative aspect-[16/10] overflow-hidden rounded-2xl bg-white/5 text-left shadow-xl outline-none ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-[var(--accent-c)] focus-visible:ring-2 focus-visible:ring-[var(--accent-c)]", i === 0 && rooms.length % 2 === 1 && "max-lg:col-span-2")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {src && <img src={src} alt="" loading={i < 6 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover transition duration-700 ease-out group-hover:scale-105" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                {r.id === now.room && <span className="absolute left-3 top-3 rounded-full bg-[var(--accent-c)] px-2.5 py-1 text-xs font-semibold text-[var(--on-accent)]">You are here</span>}
                <span className="absolute inset-x-0 bottom-0 flex items-end gap-2 p-3 sm:p-4"><span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold sm:text-lg">{liked?.has(r.id) ? "♥ " : ""}{r.name}</span>{r.note && <span className="mt-0.5 hidden text-xs leading-snug text-white/80 @min-[17rem]:line-clamp-2">{r.note}</span>}</span><ArrowRight className="mb-1 size-5 shrink-0 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100 max-sm:hidden" /></span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
/** The film's own picture nearest to the best second of a room. */
export function sharpOf(pieces: Piece[], r: Room): string | null {
  const p = pieces.find((x) => x.scan === r.scan && x.part === r.part);
  if (!p?.r.lens) return null;
  let b = p.r.path[0];
  for (const s of p.r.path) if (Math.abs(s.t - r.best) < Math.abs(b.t - r.best)) b = s;
  return b.f ? p.file(`s-${b.f}.jpg`) : null;
}

/** Seen from above, every room carries its name; a touch goes in. */
export function NamesAbove({ engine, now, rooms }: { engine: Engine | null; now: Now; rooms: Room[] }) {
  if (!engine || engine.real || now.mode !== "above" || now.veil) return null;
  return rooms.map((r) => {
    const i = engine.pieces.findIndex((p) => p.scan === r.scan && p.part === r.part);
    if (i !== now.piece) return null;
    const s = engine.ways[i].at(r.best);
    return <Pinned key={r.id} engine={engine} piece={i} at={[s.x, 1.7, s.z]}><button type="button" onClick={() => engine.room(r.id)} className="pointer-events-auto whitespace-nowrap rounded-full border border-white/30 bg-black/70 px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition hover:bg-[var(--accent-c)] hover:text-[var(--on-accent)]">{r.name}</button></Pinned>;
  });
}
