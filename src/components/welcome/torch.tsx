"use client";
// The drawing at night; a round light finds the home behind it. It drifts by
// itself and follows the pointer when there is one.
import * as React from "react";
import { useReducedMotion } from "framer-motion";
import { PHOTOS, lines, sizes } from "./photos";
import s from "./welcome.module.css";

export function Torch({ children }: { children: React.ReactNode }) {
  const section = React.useRef<HTMLElement>(null);
  const beam = React.useRef<HTMLDivElement>(null);
  const room = React.useRef<HTMLDivElement>(null);
  const aim = React.useRef<[number, number] | null>(null);
  const still = useReducedMotion();
  React.useEffect(() => {
    const [el, light, inside] = [section.current!, beam.current!, room.current!];
    let [W, H, R, x, y, frame, last] = [1, 1, 1, 0.62, 0.45, 0, 0];
    const place = () => {
      const [dx, dy] = [x * W - R, y * H - R];
      light.style.transform = `translate(${dx}px, ${dy}px)`;
      inside.style.transform = `translate(${-dx}px, ${-dy}px)`;
    };
    const step = (now: number) => {
      const near = 1 - Math.exp(-Math.min(60, now - last) / 140);
      last = now;
      const [tx, ty] = aim.current ?? [0.62 + 0.24 * Math.sin(now / 2600), 0.44 + 0.16 * Math.sin(now / 1900)];
      x += (tx - x) * near;
      y += (ty - y) * near;
      place();
      frame = requestAnimationFrame(step);
    };
    const box = new ResizeObserver(() => {
      [W, H, R] = [el.clientWidth, el.clientHeight, light.clientWidth / 2];
      Object.assign(inside.style, { width: `${W}px`, height: `${H}px` });
      place();
    });
    box.observe(el);
    const eye = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (e.isIntersecting && !still) frame = requestAnimationFrame((t) => step((last = t)));
    });
    eye.observe(el);
    return () => {
      box.disconnect();
      eye.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [still]);
  return (
    <section
      ref={section}
      className={s.torch}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        aim.current = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
      }}
      onPointerLeave={() => (aim.current = null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...lines(PHOTOS.terrace)} sizes="110vw" alt="" loading="lazy" />
      <div ref={beam} className={s.beam}>
        <div ref={room}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...sizes(PHOTOS.terrace)} sizes="110vw" alt={PHOTOS.terrace.alt} loading="lazy" />
        </div>
      </div>
      <div className={s.torchText}>{children}</div>
    </section>
  );
}
