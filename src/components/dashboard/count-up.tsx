"use client";
import * as React from "react";

/** A figure that runs up to its value, and on from there when it changes. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const at = React.useRef<HTMLSpanElement>(null);
  const shown = React.useRef(value);
  const how = React.useRef(format);
  React.useEffect(() => {
    how.current = format;
  });
  React.useEffect(() => {
    const el = at.current;
    if (!el) return;
    const from = shown.current;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      el.textContent = how.current(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      shown.current = from + (value - from) * (1 - (1 - k) ** 4);
      el.textContent = how.current(k < 1 ? shown.current : value);
      if (k < 1) frame = requestAnimationFrame(step);
      else shown.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span ref={at} aria-hidden className="tabular">{format(value)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
