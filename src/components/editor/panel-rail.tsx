"use client";
// Slim strip shown in place of a collapsed side panel: one click (or its shortcut) brings the panel back.
import * as React from "react";
import { PanelLeftOpen, PanelRightOpen, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";

export interface RailItem {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  /** Small count shown on the icon (e.g. analysis issues). */
  badge?: number;
}

export function PanelRail({
  side,
  label,
  shortcut,
  onExpand,
  items = [],
}: {
  side: "left" | "right";
  label: string;
  shortcut?: string;
  onExpand: () => void;
  items?: RailItem[];
}) {
  const Open = side === "left" ? PanelLeftOpen : PanelRightOpen;
  const tip = side === "left" ? "right" : "left";
  const btn =
    "relative flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <aside
      className={cn("hidden w-11 shrink-0 flex-col items-center gap-1 bg-card py-2 lg:flex", side === "left" ? "border-r" : "border-l")}
      aria-label={`${label} (collapsed)`}
    >
      <Tooltip content={`Show ${label.toLowerCase()}`} shortcut={shortcut} side={tip}>
        <button type="button" className={btn} onClick={onExpand} aria-label={`Show ${label.toLowerCase()}`}>
          <Open className="size-4" />
        </button>
      </Tooltip>
      {items.length > 0 && <div className="my-1 h-px w-6 bg-border" />}
      {items.map((it) => (
        <Tooltip key={it.label} content={it.label} side={tip}>
          <button type="button" className={btn} onClick={it.onClick} aria-label={it.label}>
            <it.icon className="size-4" />
            {it.badge ? (
              <span className="tabular absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-warning-soft px-1 text-[9px] font-semibold leading-4 text-warning-soft-foreground ring-1 ring-card">{it.badge}</span>
            ) : null}
          </button>
        </Tooltip>
      ))}
      <span
        className="mt-2 select-none text-[11px] font-medium tracking-wide text-muted-foreground [writing-mode:vertical-rl]"
        style={side === "left" ? { transform: "rotate(180deg)" } : undefined}
      >
        {label}
      </span>
    </aside>
  );
}
