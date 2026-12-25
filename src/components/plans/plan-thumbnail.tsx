import type { FloorPlan } from "@/lib/types";
import { planBBox, wallPolygon, wallLength } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { Layers } from "lucide-react";

/** Tiny, static preview of a plan's walls and rooms (Y flipped to screen). */
export function PlanThumbnail({ plan, className }: { plan: FloorPlan; className?: string }) {
  const bb = planBBox(plan);
  const frame = cn("flex items-center justify-center overflow-hidden rounded-lg border bg-[var(--plan-bg)]", className);
  if (!bb) {
    return (
      <div className={frame} aria-hidden>
        <Layers className="size-5 text-muted-foreground/60" />
      </div>
    );
  }
  const w = Math.max(bb.maxX - bb.minX, 0.5);
  const h = Math.max(bb.maxY - bb.minY, 0.5);
  const pad = Math.max(w, h) * 0.08;
  const flip = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${-p.y}`).join(" ");
  return (
    <div className={frame} aria-hidden>
      <svg viewBox={`${bb.minX - pad} ${-bb.maxY - pad} ${w + pad * 2} ${h + pad * 2}`} className="size-full" preserveAspectRatio="xMidYMid meet">
        {plan.rooms.map((r) =>
          r.polygon.length >= 3 ? <polygon key={r.id} points={flip(r.polygon)} fill="color-mix(in oklch, var(--primary) 12%, transparent)" /> : null,
        )}
        {plan.walls.map((wl) =>
          wallLength(wl) > 0 ? (
            <polygon
              key={wl.id}
              points={flip(wallPolygon(wl))}
              fill={wl.kind === "external" ? "var(--wall-external)" : wl.kind === "internal" ? "var(--wall-internal)" : "var(--wall-partition)"}
            />
          ) : null,
        )}
      </svg>
    </div>
  );
}
