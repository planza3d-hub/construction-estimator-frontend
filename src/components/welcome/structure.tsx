"use client";
// The drawing of a building turns to concrete from the ground up.
import * as React from "react";
import { useMotionValueEvent, useScroll, useSpring } from "framer-motion";
import { PHOTOS, lines, sizes } from "./photos";
import s from "./welcome.module.css";

const STAGES = [
  { title: "Footings", text: "Sized from the load on each column and the soil you enter." },
  { title: "Plinth beams", text: "Tied together below the ground floor walls." },
  { title: "Columns, beams, slabs", text: "Laid out from your plan, or placed by your engineer." },
  { title: "Masonry", text: "Brick or block by thickness, with every opening taken out." },
  { title: "Finishes", text: "Plaster, paint, doors, windows and railings." },
];

export function Structure() {
  const section = React.useRef<HTMLElement>(null);
  const parts = React.useRef<(HTMLElement | null)[]>([]);
  const [now, setNow] = React.useState(4);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 190, damping: 34, mass: 0.35, restDelta: 0.0002 });
  const show = React.useCallback((p: number) => {
    const v = Math.min(1, p * 1.12);
    const [up, back, line] = parts.current;
    if (up && back && line) {
      up.style.transform = line.style.transform = `translateY(${(1 - v) * 100}%)`;
      back.style.transform = `translateY(${(v - 1) * 100}%)`;
    }
    setNow(Math.min(4, Math.floor(v * 5)));
  }, []);
  useMotionValueEvent(smooth, "change", show);
  React.useEffect(() => {
    const first = requestAnimationFrame(() => show(smooth.get()));
    return () => cancelAnimationFrame(first);
  }, [show, smooth]);
  return (
    <section ref={section} className={s.structure} id="structure">
      <div className={s.structurePin}>
        <div className={s.structureText}>
          <h2>See what holds it up.</h2>
          <ol>
            {STAGES.map((x, i) => (
              <li key={x.title} data-on={i === now || undefined} data-done={i < now || undefined}>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
              </li>
            ))}
          </ol>
          <p className={s.small}>A preliminary frame for costing. Your structural engineer has the last word.</p>
        </div>
        <div className={s.site}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...lines(PHOTOS.frame)} sizes="80vw" alt="" loading="lazy" />
          <div ref={(el) => void (parts.current[0] = el)}>
            <div ref={(el) => void (parts.current[1] = el)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...sizes(PHOTOS.frame)} sizes="80vw" alt={PHOTOS.frame.alt} loading="lazy" />
            </div>
          </div>
          <span ref={(el) => void (parts.current[2] = el)} aria-hidden />
        </div>
      </div>
    </section>
  );
}
