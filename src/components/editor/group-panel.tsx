"use client";
import * as React from "react";
import { ArrowLeftRight, ArrowUpDown, Copy, CopyPlus, RotateCcw, RotateCw, Scissors, SquareDashedMousePointer, Trash2 } from "lucide-react";
import type { FloorPlan } from "@/lib/types";
import type { ElementRef } from "@/lib/geometry";
import { describeGroup, groupBBox } from "@/lib/design/selection";
import { formatLength, type LengthUnit } from "@/lib/design/units";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

export interface GroupActions {
  rotate: (cw: boolean) => void;
  mirror: (axis: "x" | "y") => void;
  duplicate: () => void;
  copy: () => void;
  cut: () => void;
  remove: () => void;
  clear: () => void;
}

export function GroupPanel({ plan, refs, unit, actions }: { plan: FloorPlan; refs: ElementRef[]; unit: LengthUnit; actions: GroupActions }) {
  const b = groupBBox(plan, refs);
  const btn = (label: string, icon: React.ReactNode, onClick: () => void, kbd?: string, danger?: boolean) => (
    <Button variant="outline" size="sm" className={danger ? "justify-start text-danger hover:text-danger" : "justify-start"} onClick={onClick}>
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {kbd && <Kbd className="ml-auto">{kbd}</Kbd>}
    </Button>
  );
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
          <SquareDashedMousePointer className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{refs.length} elements selected</p>
          <p className="text-xs text-muted-foreground">{describeGroup(refs)}</p>
          {b && (
            <p className="tabular mt-1 text-xs text-muted-foreground">
              Extent {formatLength(b.maxX - b.minX, unit)} × {formatLength(b.maxY - b.minY, unit)}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {btn("Rotate left", <RotateCcw />, () => actions.rotate(false), "R")}
        {btn("Rotate right", <RotateCw />, () => actions.rotate(true))}
        {btn("Mirror ↔", <ArrowLeftRight />, () => actions.mirror("x"))}
        {btn("Mirror ↕", <ArrowUpDown />, () => actions.mirror("y"))}
      </div>
      <div className="grid gap-2">
        {btn("Duplicate", <CopyPlus />, actions.duplicate, "Ctrl D")}
        {btn("Copy (paste on any floor)", <Copy />, actions.copy, "Ctrl C")}
        {btn("Cut", <Scissors />, actions.cut, "Ctrl X")}
        {btn("Delete", <Trash2 />, actions.remove, "Del", true)}
      </div>

      <div className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">Move:</span> drag any selected element, or nudge with arrow keys (5 cm, <Kbd>Shift</Kbd> 50 cm).
        </p>
        <p>
          <span className="font-medium text-foreground">Copy to another floor:</span> <Kbd>Ctrl C</Kbd>, switch floor, <Kbd>Ctrl V</Kbd> — it lands in the same place.
        </p>
        <p>
          <span className="font-medium text-foreground">Add / remove:</span> <Kbd>Shift</Kbd>+click an element.
        </p>
      </div>
      <Button variant="ghost" size="sm" className="w-full" onClick={actions.clear}>
        Clear selection <Kbd className="ml-1">Esc</Kbd>
      </Button>
    </div>
  );
}
