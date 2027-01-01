"use client";
// The client's own building as a small model. It lifts its floors apart on hover;
// with `turns` it can be turned by hand.
import * as React from "react";
import { useTheme } from "next-themes";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { drawFloor, fitView, homeShape, type Light } from "@/lib/home-model";
import { qk } from "@/lib/query-keys";
import type { FloorPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

const REST = -0.12;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function HomeModel({
  plans,
  light = "day",
  turns = false,
  open = false,
  className,
  label,
}: {
  plans: FloorPlan[];
  light?: Light;
  /** Can be turned by dragging. */
  turns?: boolean;
  /** Floors lifted apart. */
  open?: boolean;
  className?: string;
  label?: string;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const shape = React.useMemo(() => homeShape(plans), [plans]);
  const angle = React.useRef(REST);
  const swung = React.useRef<typeof shape>(null);
  const drag = React.useRef<{ x: number; from: number } | null>(null);
  const [size, setSize] = React.useState<{ w: number; h: number } | null>(null);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const paint = React.useCallback(() => {
    if (!shape || !size || !box.current || size.w < 2 || size.h < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const view = fitView(shape, size.w, size.h, angle.current, turns);
    box.current.querySelectorAll("canvas").forEach((c, i) => {
      const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
      if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      drawFloor(ctx, shape, i, view, light);
    });
  }, [shape, size, light, turns]);

  // a model that turns swings into place once
  React.useEffect(() => {
    if (!turns || !shape || !size || swung.current === shape || calm()) {
      paint();
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      if (!drag.current) angle.current = REST - 0.75 * (1 - k) ** 3;
      paint();
      if (k === 1 || drag.current) swung.current = shape;
      if (k < 1 && !drag.current) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [turns, shape, size, paint]);

  if (!shape) return <NoModel className={className} />;
  const turnBy = (d: number) => {
    angle.current += d;
    paint();
  };
  return (
    <div
      ref={box}
      role="img"
      aria-label={label ?? "Model of the building"}
      tabIndex={turns ? 0 : undefined}
      className={cn("relative select-none", turns && "cursor-grab touch-pan-y rounded-lg active:cursor-grabbing", className)}
      onPointerDown={turns ? (e) => {
        drag.current = { x: e.clientX, from: angle.current };
        e.currentTarget.setPointerCapture(e.pointerId);
      } : undefined}
      onPointerMove={turns ? (e) => {
        if (!drag.current) return;
        angle.current = drag.current.from + (e.clientX - drag.current.x) * 0.008;
        paint();
      } : undefined}
      onPointerUp={turns ? () => void (drag.current = null) : undefined}
      onPointerCancel={turns ? () => void (drag.current = null) : undefined}
      onKeyDown={turns ? (e) => {
        if (e.key === "ArrowLeft") turnBy(-0.15);
        if (e.key === "ArrowRight") turnBy(0.15);
      } : undefined}
    >
      {shape.floors.map((_, i) => (
        <canvas
          key={i}
          aria-hidden
          className="home-floor pointer-events-none absolute inset-0 size-full"
          style={{ "--n": i, "--gap": open ? 1 : 0 } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

function NoModel({ className, loading, failed }: { className?: string; loading?: boolean; failed?: boolean }) {
  return (
    <div className={cn("drawing-placeholder relative flex flex-col items-center justify-center gap-1", className)} aria-busy={loading}>
      <span aria-hidden className={cn("h-3/4 max-h-44 w-full", loading && "animate-pulse")} />
      {!loading && <span className="text-xs text-muted-foreground">{failed ? "Preview unavailable" : "Not drawn yet"}</span>}
    </div>
  );
}

/** The model of a project; its plans are fetched when the card comes into view. */
export function ProjectModel({ id, name, ...rest }: { id: string; name?: string } & Omit<React.ComponentProps<typeof HomeModel>, "plans" | "label">) {
  const { resolvedTheme } = useTheme();
  const at = React.useRef<HTMLDivElement>(null);
  const [near, setNear] = React.useState(!!rest.turns); // the large one at the top: at once
  React.useEffect(() => {
    const el = at.current;
    if (!el || near) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "300px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [near]);
  const plans = useQuery({ queryKey: qk.projects.plans(id), queryFn: () => api.plans.list(id), enabled: near, staleTime: 5 * 60_000 });
  return (
    <div ref={at} className={rest.className}>
      {plans.data ? <HomeModel light={resolvedTheme === "dark" ? "night" : "day"} {...rest} plans={plans.data} label={name ? `Model of ${name}` : undefined} className="size-full" /> : <NoModel failed={plans.isError} loading={!plans.isError} className="size-full" />}
    </div>
  );
}
