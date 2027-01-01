"use client";
// A floor plan draws itself, gets its floors and furniture, then stands up as a
// home. Lines and picture come from one set of measurements, so they match.
import * as React from "react";
import { useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "framer-motion";
import s from "./welcome.module.css";

type Box = [x: number, y: number, w: number, h: number];
// percent of the picture; every wall that has no window or door in it
const WALLS: Box[] = [[9.88,7.21,5.73,1.53],[26.5,7.21,9.74,1.53],[49.43,7.21,7.45,1.53],[62.61,7.21,9.74,1.53],[84.39,7.21,5.73,1.53],[88.97,8.74,1.15,7.64],[88.97,27.08,1.15,27.51],[88.97,66.81,1.15,7.64],[82.09,74.45,8.02,1.53],[44.27,74.45,17.19,1.53],[9.88,74.45,9.17,1.53],[9.88,67.57,1.15,6.88],[9.88,48.09,1.15,7.26],[9.88,27.08,1.15,13.37],[9.88,8.74,1.15,8.41],[31.32,8.74,0.69,9.93],[31.32,29.37,0.69,6.88],[11.03,35.79,20.97,0.92],[53.09,8.74,0.69,27.51],[53.09,35.79,4.36,0.92],[62.03,35.79,6.3,0.92],[65.7,8.74,0.69,27.51],[73.5,35.79,15.47,0.92],[53.09,44.96,2.64,0.92],[60.89,44.96,28.08,0.92],[53.09,45.42,0.69,29.04]]; // prettier-ignore
const ROOMS: { name: string; at: Box; size: [number, number] }[] = [
  { name: "Kitchen", at: [11.03, 8.74, 20.29, 27.05], size: [3.54, 3.54] },
  { name: "Dining", at: [32.01, 8.74, 21.09, 27.05], size: [3.68, 3.54] },
  { name: "Bath", at: [53.78, 8.74, 11.92, 27.05], size: [2.08, 3.54] },
  { name: "Bedroom 2", at: [66.39, 8.74, 22.58, 27.05], size: [3.94, 3.54] },
  { name: "Living", at: [11.03, 36.7, 42.06, 37.75], size: [7.34, 4.94] },
  { name: "Bedroom 1", at: [53.78, 45.87, 35.19, 28.58], size: [6.14, 3.74] },
  { name: "Deck", at: [15.26, 76, 35.28, 19.6], size: [6.5, 2.85] },
  { name: "Pool", at: [55.97, 81.48, 31.48, 11.94], size: [5.8, 1.65] },
];
const STEPS = [
  { title: "Draw it", text: "Upload a DWG, DXF or PDF, or draw the walls yourself. Every room measures itself." },
  { title: "Furnish it", text: "Doors, floors, furniture, a deck, a pool: everything goes in at true size." },
  { title: "Stand it up", text: "The same plan becomes the home. Move a wall here and it moves there too." },
];
const FRAMES = 72;
const HEIGHT = 640; // of the section, in screen heights; the same as in the stylesheet
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (v: number) => v * v * (3 - 2 * v);

/** Holds the turning home: files are fetched rough to fine, only pictures close to the current one are kept unpacked. */
function reel(canvas: HTMLCanvasElement, folder: string) {
  const files: (Blob | undefined)[] = [];
  const open = new Map<number, ImageBitmap>();
  const busy = new Set<number>();
  const ctx = canvas.getContext("2d")!;
  let [want, shown, dead] = [0, -1, false];
  const near = (has: (i: number) => boolean) => {
    for (let d = 0; d < FRAMES; d++) for (const i of [want - d, want + d]) if (i >= 0 && i < FRAMES && has(i)) return i;
    return -1;
  };
  const paint = () => {
    const i = near((k) => open.has(k));
    if (i < 0 || i === shown) return;
    const bitmap = open.get(i)!;
    if (canvas.width !== bitmap.width) [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    shown = i;
  };
  const unpack = (i: number) => {
    if (i < 0 || !files[i] || open.has(i) || busy.has(i)) return;
    busy.add(i);
    void createImageBitmap(files[i]).then((b) => {
      busy.delete(i);
      if (dead || Math.abs(i - want) > 12) return b.close();
      open.set(i, b);
      paint();
    });
  };
  const seek = (i: number) => {
    want = i;
    for (const [k, b] of open) {
      if (Math.abs(k - i) <= 12 || k === shown) continue;
      b.close();
      open.delete(k);
    }
    if (!files[i]) unpack(near((k) => !!files[k]));
    for (let d = -6; d <= 6; d++) unpack(i + d);
    paint();
  };
  const order = [...new Set([0, FRAMES - 1, ...[12, 6, 3, 1].flatMap((n) => Array.from({ length: Math.ceil(FRAMES / n) }, (_, k) => k * n))])];
  const next = async () => {
    for (let i = order.shift(); i !== undefined && !dead; i = order.shift()) {
      const got = await fetch(`/welcome/${folder}/${String(i).padStart(2, "0")}.webp`).then((r) => (r.ok ? r.blob() : undefined), () => undefined);
      files[i] = got;
      if (Math.abs(i - want) <= 6) unpack(i);
    }
  };
  for (let k = 0; k < 5; k++) void next();
  return { seek, stop: () => ((dead = true), open.forEach((b) => b.close())) };
}

export function Plan() {
  const section = React.useRef<HTMLElement>(null);
  const walls = React.useRef<(HTMLElement | null)[]>([]);
  const parts = React.useRef<Record<string, HTMLElement | null>>({});
  const film = React.useRef<ReturnType<typeof reel> | null>(null);
  const [step, setStep] = React.useState(0);
  const [named, setNamed] = React.useState(true);
  const [room, setRoom] = React.useState<number | null>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 19, mass: 1, restDelta: 0.00002, restSpeed: 0.0001 });

  const show = React.useCallback(
    (p: number) => {
      const { lines, walls: outline, wipe, back, edge, photo, turn } = parts.current;
      if (still || !lines || !wipe || !back || !edge || !photo || !turn || !outline) return;
      const u = p * HEIGHT - 100; // screen heights scrolled since the section reached the top, in percent
      walls.current.forEach((w, i) => {
        if (w) w.style.transform = `scale${WALLS[i][2] * 4 > WALLS[i][3] * 3 ? "X" : "Y"}(${soft(clamp((u + 50 - i * 2.5) / 28))})`;
      });
      const seen = soft(clamp((u - 14) / 34));
      const over = soft(clamp((u - 155) / 100));
      const up = clamp((u - 305) / 185);
      Object.assign(lines.style, { opacity: String(seen), visibility: over < 1 ? "visible" : "hidden" });
      outline.style.visibility = over < 1 ? "visible" : "hidden";
      wipe.style.transform = `translateX(${(over - 1) * 100}%)`;
      back.style.transform = `translateX(${(1 - over) * 100}%)`;
      Object.assign(edge.style, { transform: `translateX(${over * 100}%)`, opacity: String(clamp(Math.min(over, 1 - over) * 30)) });
      const frame = Math.round(up * (FRAMES - 1));
      film.current?.seek(frame);
      const turning = frame > 0 && !!film.current;
      photo.style.visibility = turning ? "hidden" : "visible";
      turn.style.visibility = turning ? "visible" : "hidden";
      setStep(u < 150 ? 0 : u < 300 ? 1 : 2);
      const flat = u > 36 && u < 292;
      setNamed(flat);
      // a switched-off button never hears the mouse leave: let go of its room here
      if (!flat) setRoom(null);
    },
    [still],
  );
  useMotionValueEvent(smooth, "change", show);
  React.useEffect(() => {
    if (still) return;
    for (const el of section.current!.querySelectorAll<HTMLElement>("[data-part]")) parts.current[el.dataset.part!] = el;
    // Opening a sample link can restore scroll before the spring receives its first event.
    const place = () => {
      const bounds = section.current!.getBoundingClientRect();
      const progress = clamp((window.innerHeight - bounds.top) / bounds.height);
      smooth.jump(progress);
      show(progress);
    };
    const first = requestAnimationFrame(place);
    // the turning home is only fetched by people who are about to see it
    const eye = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || film.current) return;
        film.current = reel(parts.current.turn as HTMLCanvasElement, innerWidth < 861 ? "plan-s" : "plan");
        place();
      },
      { rootMargin: "150% 0px" },
    );
    eye.observe(section.current!);
    return () => {
      cancelAnimationFrame(first);
      eye.disconnect();
      film.current?.stop();
      film.current = null;
    };
  }, [show, smooth, still]);

  return (
    <section ref={section} className={s.plan} id="plan">
      <span id="furnished" className={s.furnished} aria-hidden />
      <div className={s.planPin}>
        <div className={s.planText}>
          <h2>It all starts with a flat floor plan.</h2>
          <ol>
            {STEPS.map((x, i) => (
              <li key={x.title} data-on={i === step || undefined} data-done={i < step || undefined}>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
              </li>
            ))}
          </ol>
          <p className={s.small}>An example home, made for this page.</p>
        </div>
        <div className={s.planStage} data-named={named || undefined}>
          <div data-part="lines" className={s.planLines}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/welcome/plan-line.svg" alt="" loading="lazy" />
          </div>
          <div data-part="walls">
            {WALLS.map(([x, y, w, h], i) => (
              <i key={i} ref={(el) => void (walls.current[i] = el)} className={s.planWall} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} aria-hidden />
            ))}
          </div>
          <div data-part="wipe" className={s.planWipe}>
            <div data-part="back">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-part="photo" src="/welcome/plan-1600.webp" srcSet="/welcome/plan-1000.webp 1000w, /welcome/plan-1600.webp 1600w, /welcome/plan-2400.webp 2400w" sizes="(max-width: 860px) 100vw, 62vw" alt="The same plan with marble and wood floors, furniture, a timber deck and a pool, seen from above" loading="lazy" />
              <canvas data-part="turn" width={16} height={12} aria-hidden />
            </div>
          </div>
          <span data-part="edge" className={s.planEdge} aria-hidden />
          <span className={s.dimX} aria-hidden>
            <b>14.00 m</b>
          </span>
          <span className={s.dimY} aria-hidden>
            <b>9.00 m</b>
          </span>
          {ROOMS.map(({ name, at: [x, y, w, h], size: [a, b] }, i) => (
            <button key={name} type="button" className={s.planRoom} disabled={!named} aria-pressed={named && room === i} onPointerEnter={(e) => e.pointerType === "mouse" && setRoom(i)} onPointerLeave={(e) => e.pointerType === "mouse" && setRoom(null)} onClick={() => setRoom(room === i ? null : i)} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, "--i": i } as React.CSSProperties}>
              <span>
                <b>{name}</b>
                <small>{room === i ? `${a.toFixed(2)} × ${b.toFixed(2)} m` : `${(a * b).toFixed(1)} m²`}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
