"use client";
import * as React from "react";
import { Focus, Hand, Maximize, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";
import { TOOLS, type ToolId } from "./tools";

/** Floating vertical tool palette. */
export function ToolPalette({ tool, setTool, hasUnderlay }: { tool: ToolId; setTool: (t: ToolId) => void; hasUnderlay: boolean }) {
  return (
    <div role="toolbar" aria-label="Drawing tools" aria-orientation="vertical" className="absolute left-3 top-3 z-10 flex flex-col gap-0.5 rounded-xl border bg-card/95 p-1 shadow-lg backdrop-blur">
      {TOOLS.map((t) => {
        const disabled = t.id === "calibrate" && !hasUnderlay;
        const active = tool === t.id;
        return (
          <Tooltip key={t.id} content={disabled ? "Calibrate (needs an underlay image)" : t.label} shortcut={t.key} side="right">
            <button
              type="button"
              aria-pressed={active}
              aria-label={`${t.label} (${t.key})`}
              disabled={disabled}
              onClick={() => setTool(t.id)}
              className={cn(
                "flex size-9 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35",
                active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function ZoomControls({
  zoomPct,
  onIn,
  onOut,
  onFit,
  onSelection,
  onPan,
  panActive,
}: {
  zoomPct: number;
  onIn: () => void;
  onOut: () => void;
  onFit: () => void;
  /** Frame the selection (absent when nothing is selected). */
  onSelection?: () => void;
  onPan?: () => void;
  panActive?: boolean;
}) {
  const btn = "flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-xl border bg-card/95 p-1 shadow-lg backdrop-blur">
      {onPan && (
        <Tooltip content="Hand — drag to move the drawing" shortcut="H">
          <button type="button" className={cn(btn, panActive && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground")} onClick={onPan} aria-label="Hand (pan)" aria-pressed={!!panActive}>
            <Hand className="size-4" />
          </button>
        </Tooltip>
      )}
      <Tooltip content="Zoom out" shortcut="-">
        <button type="button" className={btn} onClick={onOut} aria-label="Zoom out">
          <Minus className="size-4" />
        </button>
      </Tooltip>
      <span className="tabular w-12 text-center text-xs font-medium">{zoomPct}%</span>
      <Tooltip content="Zoom in" shortcut="+">
        <button type="button" className={btn} onClick={onIn} aria-label="Zoom in">
          <Plus className="size-4" />
        </button>
      </Tooltip>
      <Tooltip content="Fit to screen" shortcut="F">
        <button type="button" className={btn} onClick={onFit} aria-label="Fit to screen">
          <Maximize className="size-4" />
        </button>
      </Tooltip>
      <Tooltip content={onSelection ? "Zoom to selection" : "Zoom to selection (select something first)"} shortcut="Shift F">
        <button type="button" className={cn(btn, "disabled:opacity-35")} onClick={onSelection} disabled={!onSelection} aria-label="Zoom to selection">
          <Focus className="size-4" />
        </button>
      </Tooltip>
    </div>
  );
}
