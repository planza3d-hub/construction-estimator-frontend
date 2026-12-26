"use client";
// One continuous flight: the drawing becomes the house, then every picture
// opens inside a window, a doorway or a mirror of the one before it.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, MoveHorizontal } from "lucide-react";
import { useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { inApp } from "./brand";
import { PHOTOS, lines, sizes, type Box, type Photo } from "./photos";
import s from "./welcome.module.css";

type Stop = { photo: Photo; name: string; text: string; door?: Box; /** a round opening */ arch?: boolean; focus: [number, number] };
const STOPS: Stop[] = [
  { photo: PHOTOS.villa, name: "Arrive", text: "", door: [0.75, 0.38, 0.985, 0.7], focus: [0.78, 0.42] },
  { photo: PHOTOS.living, name: "Living", text: "Walk every room at eye level, from the front door to the balcony.", door: [0.797, 0.25, 1, 0.71], focus: [0.72, 0.6] },
  { photo: PHOTOS.dining, name: "Dining", text: "Doors, windows and wall lengths come from your drawing, to scale.", door: [0, 0.02, 0.235, 0.74], focus: [0.4, 0.5] },
  { photo: PHOTOS.kitchen, name: "Kitchen", text: "Choose the counter, the shutters and the tiles, and see them in place.", door: [0.172, 0.36, 0.768, 0.612], focus: [0.5, 0.6] },
  { photo: PHOTOS.bedroom, name: "Bedroom", text: "Change walls, floor, lights and furniture one room at a time.", door: [0.4585, 0.125, 0.5915, 0.3615], arch: true, focus: [0.525, 0.5] },
  { photo: PHOTOS.bath, name: "Bath", text: "Tiles, waterproofing and fittings go straight into the quantities.", door: [0.365, 0.2, 0.625, 0.66], focus: [0.5, 0.5] },
  { photo: PHOTOS.pool, name: "Evening", text: "Set any hour, from noon sun to lit windows after dark.", focus: [0.5, 0.6] },
];
const LAST = STOPS.length - 1;
const HOLD = 0.28;
/** Extra scroll at the start, for wiping the drawing away. */
const OPEN = 0.5;
const SPAN = OPEN + LAST + HOLD;
const HEADLINE = "Walk into the home while it’s still a drawing.";
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Where a picture sits so that it covers the view; the same rule as object-position. */
function cover({ photo, focus }: Stop, W: number, H: number) {
  const k = Math.max(W / photo.w, H / photo.h);
  const [w, h] = [photo.w * k, photo.h * k];
  return { w, h, x: focus[0] * (W - w), y: focus[1] * (H - h) };
}

const soft = (v: number) => v * v * (3 - 2 * v);
/** Where the line between drawing and home rests after the opening; the same as in slideOut. */
const REST = 68;

export function Journey() {
  const section = React.useRef<HTMLElement>(null);
  const pin = React.useRef<HTMLDivElement>(null);
  const size = React.useRef([1, 1]);
  const hero = React.useRef<HTMLDivElement>(null);
  const sweep = React.useRef<HTMLDivElement>(null);
  const wipe = React.useRef<HTMLDivElement>(null);
  const back = React.useRef<HTMLDivElement>(null);
  const gone = React.useRef(0);
  const held = React.useRef(false);
  const layers = React.useRef<(HTMLDivElement | null)[]>([]);
  const [now, setNow] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  // the opening picture first, then two rooms ahead, then the rest once it is quiet
  const [quiet, setQuiet] = React.useState(false);
  React.useEffect(() => {
    if (!ready) return;
    const later = window.setTimeout(() => setQuiet(true), 4500);
    return () => window.clearTimeout(later);
  }, [ready]);
  const reach = quiet ? LAST : ready ? now + 2 : 0;
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  // critically damped: the speed itself changes gradually, so single wheel clicks melt together
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 19, mass: 1, restDelta: 0.00002, restSpeed: 0.0001 });

  const line = useSpring(REST, { stiffness: 420, damping: 41, mass: 1 });

  // The drawing slides away while its picture slides back: it looks cut, nothing is redrawn.
  // `translate` adds to the opening animation, so scrolling can take over at any moment.
  const cut = React.useCallback(() => {
    const off = (held.current ? 100 - line.get() : 0) + gone.current * 110;
    if (wipe.current) wipe.current.style.translate = `${-off}% 0`;
    if (back.current) back.current.style.translate = `${off}% 0`;
  }, [line]);
  useMotionValueEvent(line, "change", cut);
  const drag = (to: number) => {
    if (!held.current) {
      const el = wipe.current!;
      line.jump(100 + (new DOMMatrix(getComputedStyle(el).transform).m41 / el.offsetWidth) * 100);
      held.current = true;
      sweep.current!.dataset.held = "";
      cut();
    }
    line.set(to);
  };

  const draw = React.useCallback(
    (p: number) => {
      if (still) return;
      const [W, H] = size.current;
      const from = clamp(p) * SPAN;
      const at = Math.max(0, from - OPEN);
      const i = Math.min(LAST, Math.floor(at));
      const raw = i === LAST ? 0 : clamp((at - i - HOLD) / (1 - HOLD));
      const t = soft(raw);
      // the first scroll wipes the rest of the drawing away
      const leave = clamp(from / (OPEN + 0.24));
      gone.current = soft(leave);
      cut();
      if (sweep.current) sweep.current.style.visibility = leave < 1 ? "visible" : "hidden";
      if (hero.current) Object.assign(hero.current.style, { opacity: String(1 - soft(clamp(leave * 1.25))), transform: `translateY(${-90 * soft(leave)}px)`, visibility: leave < 1 ? "visible" : "hidden" });
      setNow(raw > 0.62 ? i + 1 : i);
      layers.current.forEach((layer, k) => {
        if (!layer) return;
        const on = k === i || k === i + 1;
        layer.style.visibility = on ? "visible" : "hidden";
        if (!on) return;
        // the next room is drawn ahead of time, unseen, so that it never stutters in
        if (k === i) Object.assign(layer.style, { transform: "none", clipPath: "none", opacity: "1" });
        else if (raw === 0) Object.assign(layer.style, { transform: "none", clipPath: "none", opacity: "0.001" });
      });
      const [out, into] = [layers.current[i], layers.current[i + 1]];
      const stop = STOPS[i];
      if (!out || !into || !stop.door || raw === 0) return;
      const c = cover(stop, W, H);
      const [x0, y0, x1, y1] = [c.x + stop.door[0] * c.w, c.y + stop.door[1] * c.h, c.x + stop.door[2] * c.w, c.y + stop.door[3] * c.h];
      const [cx, cy, rw, rh] = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
      // zoom about the one point that brings the opening to the middle at the end
      const S = Math.max(W / rw, H / rh) * (stop.arch ? 1.2 : 1.04);
      const z = S ** t;
      const [px, py] = [(S * cx - W / 2) / (S - 1), (S * cy - H / 2) / (S - 1)];
      // never past the edge of the picture itself
      const tx = clamp(px * (1 - z), W - (c.x + c.w) * z, -c.x * z);
      const ty = clamp(py * (1 - z), H - (c.y + c.h) * z, -c.y * z);
      out.style.transformOrigin = "0 0";
      into.style.transformOrigin = "50% 50%";
      out.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      const [mx, my] = [tx + cx * z, ty + cy * z];
      const [hw, hh] = [(rw * z) / 2, (rh * z) / 2];
      const reachX = Math.max(mx - Math.max(0, mx - hw), Math.min(W, mx + hw) - mx);
      const reachY = Math.max(my - Math.max(0, my - hh), Math.min(H, my + hh) - my);
      const q = Math.max((2 * reachX) / W, (2 * reachY) / H) * (1 + 0.22 * (1 - t));
      const [ix, iy] = [Math.max(0, W / 2 - hw / q), Math.max(0, H / 2 - hh / q)];
      const round = stop.arch ? `${hw / q}px` : "0";
      into.style.transform = `translate(${mx - W / 2}px, ${my - H / 2}px) scale(${q})`;
      into.style.clipPath = stop.arch ? `inset(${H / 2 - hh / q}px ${W / 2 - hw / q}px round ${round})` : `inset(${iy}px ${ix}px)`;
      into.style.opacity = String(clamp(raw / 0.22));
    },
    [still, cut],
  );
  useMotionValueEvent(smooth, "change", draw);
  React.useEffect(() => {
    const again = () => {
      const [W, H] = (size.current = [pin.current!.clientWidth, pin.current!.clientHeight]);
      layers.current.forEach((layer, k) => {
        const c = cover(STOPS[k], W, H);
        if (!still) Object.assign((layer!.firstElementChild as HTMLElement).style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` });
      });
      draw(smooth.get());
    };
    const first = requestAnimationFrame(again);
    const box = new ResizeObserver(again);
    box.observe(pin.current!);
    return () => {
      cancelAnimationFrame(first);
      box.disconnect();
    };
  }, [draw, smooth, still]);

  const go = (i: number) => {
    const el = section.current!;
    const run = el.offsetHeight - pin.current!.clientHeight;
    window.scrollTo({ top: el.offsetTop + (i ? (run * (OPEN + i + HOLD / 2)) / SPAN : 0), behavior: "smooth" });
  };

  return (
    <section ref={section} className={s.journey} id="top">
      <div ref={pin} className={s.pin} data-ready={ready || undefined} data-inside={now > 0 || undefined}>
        {STOPS.map((stop, i) => (
          <div key={stop.name} ref={(el) => void (layers.current[i] = el)} className={s.layer} data-far={i > reach || undefined} style={{ "--fx": `${stop.focus[0] * 100}%`, "--fy": `${stop.focus[1] * 100}%` } as React.CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...sizes(stop.photo)} sizes="(max-width: 860px) 200vw, 150vw" alt={stop.photo.alt} ref={i ? undefined : (el) => void (el?.complete && el.naturalWidth && setReady(true))} onLoad={(e) => (i ? void e.currentTarget.decode().catch(() => {}) : setReady(true))} decoding="async" loading={i ? "lazy" : "eager"} fetchPriority={i ? "auto" : "high"} />
          </div>
        ))}
        <div ref={sweep} className={s.sweep}>
          <div ref={wipe} className={s.wipe}>
            <div className={s.paper}>
              <div ref={back}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...lines(PHOTOS.villa)} sizes="(max-width: 860px) 200vw, 150vw" alt="" fetchPriority="high" style={{ objectPosition: "78% 42%" }} />
              </div>
            </div>
            <span className={s.divider} aria-hidden>
              <i>
                <MoveHorizontal />
              </i>
            </span>
          </div>
        </div>
        <span className={s.shade} aria-hidden />
        <div ref={hero} className={s.heroText}>
          <h1>
            {HEADLINE.split(" ").map((w, i) => (
              <React.Fragment key={i}>
                <span style={{ animationDelay: `${i * 70}ms` }}>{w}</span>{" "}
              </React.Fragment>
            ))}
          </h1>
          <div>
            <p>Upload a floor plan. Get a 3D home you can walk through, rooms you can restyle, and a bill of quantities measured from the same walls.</p>
            <Link href={inApp("/design")} className={s.primary}>
              Open the studio <ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
        <input className={s.slide} type="range" min={0} max={100} step={0.5} defaultValue={REST} disabled={now > 0} onChange={(e) => drag(Number(e.currentTarget.value))} aria-label="Slide between the drawing and the finished home" />
        <ol className={s.stops}>
          {STOPS.slice(1).map((stop, i) => (
            <li key={stop.name} data-on={now === i + 1 || undefined}>
              <h2>{stop.name}</h2>
              <p>{stop.text}</p>
            </li>
          ))}
        </ol>
        <nav className={s.rail} aria-label="Rooms on the way">
          {STOPS.map((stop, i) => (
            <button key={stop.name} type="button" aria-current={i === now || undefined} onClick={() => go(i)}>
              {stop.name}
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
