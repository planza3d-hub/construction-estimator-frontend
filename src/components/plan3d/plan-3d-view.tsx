"use client";
import * as React from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { Armchair, Box as BoxIcon, Camera, Crosshair, Eye, EyeOff, Scissors, SquareDashedTopSolid, Tag } from "lucide-react";
import type { FloorPlan, ProjectIntake } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { DEFAULT_HEIGHTS, floorPieces, type Heights } from "./model";
import { roomKindLabel } from "./labels";
import { FINISH_LABEL, flooringFor } from "./flooring";
import type { CameraPreset } from "./scene";

const Scene = dynamic(() => import("./scene"), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <BoxIcon className="size-4 animate-pulse" /> Building 3D model…
      </div>
    </div>
  ),
});

/** Clear heights from the project's requirements (floor-to-floor minus slab). */
export function heightsFromIntake(intake?: ProjectIntake | null): Heights {
  if (!intake) return DEFAULT_HEIGHTS;
  const ftf = intake.building?.typical_floor_height ?? 3.0;
  const slab = intake.structure?.slab_thickness ?? 0.125;
  const o = intake.openings;
  return {
    wall: Math.max(2.2, ftf - slab),
    door: o?.door_height ?? DEFAULT_HEIGHTS.door,
    window: o?.window_height ?? DEFAULT_HEIGHTS.window,
    sill: o?.window_sill ?? DEFAULT_HEIGHTS.sill,
    ventilator: o?.ventilator_height ?? DEFAULT_HEIGHTS.ventilator,
    ventilatorSill: o?.ventilator_sill ?? DEFAULT_HEIGHTS.ventilatorSill,
  };
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Plan3DView({
  plan,
  intake,
  className,
  compact = false,
}: {
  plan: FloorPlan;
  intake?: ProjectIntake | null;
  className?: string;
  /** Smaller toolbar for previews (e.g. right after import). */
  compact?: boolean;
}) {
  const { resolvedTheme } = useTheme();
  const [preset, setPreset] = React.useState<CameraPreset>("top");
  const [cutaway, setCutaway] = React.useState(false);
  const [furniture, setFurniture] = React.useState(true);
  const [labels, setLabels] = React.useState(true);
  const [frameToken, setFrameToken] = React.useState(0);
  const [webgl] = React.useState(() => (typeof window === "undefined" ? true : hasWebGL()));
  const wrap = React.useRef<HTMLDivElement>(null);

  const heights = React.useMemo(() => heightsFromIntake(intake), [intake]);
  const finishes = intake?.finishes ?? null;
  const pieces = React.useMemo(() => floorPieces(plan, (k) => flooringFor(k, finishes)), [plan, finishes]);
  const legend = React.useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of pieces) if (p.finish) seen.set(p.finish, (seen.get(p.finish) ?? 0) + p.area);
    return [...seen.entries()].sort((a, b) => b[1] - a[1]);
  }, [pieces]);
  const labelEls = React.useRef(new Map<string, HTMLElement>());
  const bottomInset = compact || legend.length === 0 ? 0 : 44 + legend.length * 17;

  const saveImage = () => {
    const c = wrap.current?.querySelector("canvas");
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${plan.name.replace(/[^\w-]+/g, "_") || "plan"}_3d.png`;
    a.click();
  };

  const empty = plan.walls.length === 0 && !(plan.objects?.length);

  return (
    <div ref={wrap} className={cn("relative size-full overflow-hidden", className)}>
      {!webgl ? (
        <div className="flex size-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
          3D view needs WebGL, which this browser or device has turned off.
        </div>
      ) : empty ? (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center">
          <BoxIcon className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Draw or import walls to see the plan in 3D.</p>
        </div>
      ) : (
        <Scene
          plan={plan}
          heights={heights}
          finishes={finishes}
          preset={preset}
          cutaway={cutaway}
          showFurniture={furniture}
          showLabels={labels}
          dark={resolvedTheme === "dark"}
          frameToken={frameToken}
          labelEls={labelEls}
          bottomInset={bottomInset}
        />
      )}

      {!empty && webgl && labels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {pieces.map((p) => (
            <div
              key={p.key}
              ref={(el) => {
                if (el) labelEls.current.set(p.key, el);
                else labelEls.current.delete(p.key);
              }}
              className={cn("group absolute left-0 top-0 whitespace-nowrap rounded-md border border-black/5 bg-white/85 text-center opacity-0 shadow-sm backdrop-blur-sm will-change-transform dark:border-white/10 dark:bg-zinc-900/80", compact ? "px-1 py-0.5" : "px-2 py-1")}
            >
              <div className={cn("font-semibold leading-tight text-zinc-900 dark:text-zinc-50", compact ? "text-[9px]" : "text-[11px]")}>{p.room.name || roomKindLabel(p.room.kind)}</div>
              {/* a small preview has room for the names only */}
              {!compact && (
                <div className="text-[10px] leading-tight text-zinc-500 group-data-small:hidden tabular-nums dark:text-zinc-400">
                  {p.area.toFixed(2)} m² · {Math.round(p.area * 10.7639)} sqft
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!empty && webgl && (
        <>
          {/* toolbar */}
          <div className={cn("absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1 rounded-xl border bg-card/90 p-1 shadow-lg backdrop-blur", compact && "top-2 scale-90")}>
            <div className="flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Camera">
              {(
                [
                  ["top", "Top", <SquareDashedTopSolid key="t" />],
                  ["bird", "3D", <BoxIcon key="b" />],
                ] as const
              ).map(([v, label, icon]) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={preset === v}
                  onClick={() => {
                    setPreset(v);
                    setFrameToken((t) => t + 1);
                  }}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition [&_svg]:size-3.5",
                    preset === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
            <div className="mx-0.5 h-5 w-px bg-border" />
            <Tooltip content={cutaway ? "Show full-height walls" : "Cut walls at 1.25 m to see inside"}>
              <Button variant={cutaway ? "soft" : "ghost"} size="icon-sm" aria-pressed={cutaway} aria-label="Cutaway walls" onClick={() => setCutaway((v) => !v)}>
                <Scissors />
              </Button>
            </Tooltip>
            <Tooltip content={furniture ? "Hide furniture" : "Show furniture"}>
              <Button variant={furniture ? "soft" : "ghost"} size="icon-sm" aria-pressed={furniture} aria-label="Furniture" onClick={() => setFurniture((v) => !v)}>
                <Armchair />
              </Button>
            </Tooltip>
            <Tooltip content={labels ? "Hide room labels" : "Show room labels"}>
              <Button variant={labels ? "soft" : "ghost"} size="icon-sm" aria-pressed={labels} aria-label="Room labels" onClick={() => setLabels((v) => !v)}>
                {labels ? <Tag /> : <EyeOff />}
              </Button>
            </Tooltip>
            <Tooltip content="Re-centre view">
              <Button variant="ghost" size="icon-sm" aria-label="Re-centre view" onClick={() => setFrameToken((t) => t + 1)}>
                <Crosshair />
              </Button>
            </Tooltip>
            {!compact && (
              <Tooltip content="Save image (PNG)">
                <Button variant="ghost" size="icon-sm" aria-label="Save image" onClick={saveImage}>
                  <Camera />
                </Button>
              </Tooltip>
            )}
          </div>

          {/* legend */}
          {legend.length > 0 && !compact && (
            <div className="absolute bottom-3 left-3 rounded-xl border bg-card/90 px-3 py-2 text-xs shadow-lg backdrop-blur">
              <div className="mb-1 flex items-center gap-1.5 font-medium">
                <Eye className="size-3.5 text-muted-foreground" /> Floor finishes (as estimated)
              </div>
              <ul className="space-y-0.5 text-muted-foreground">
                {legend.map(([f, area]) => (
                  <li key={f} className="flex justify-between gap-4">
                    <span>{FINISH_LABEL[f as keyof typeof FINISH_LABEL]}</span>
                    <span className="tabular-nums">{area.toFixed(1)} m²</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-md bg-card/80 px-2 py-1 text-[11px] text-muted-foreground backdrop-blur">
            <span className="pointer-coarse:hidden">Drag to turn · right-drag to move · scroll to zoom</span>
            <span className="hidden pointer-coarse:inline">One finger turns · two fingers move and zoom</span>
          </div>
        </>
      )}
    </div>
  );
}
