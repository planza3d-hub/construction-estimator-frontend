"use client";
import * as React from "react";
import { toast } from "sonner";
import { ChevronDown, Download, FileCode, FileDown, ImageDown, Printer } from "lucide-react";
import type { FloorPlan } from "@/lib/types";
import { errorMessage } from "@/lib/api";
import { downloadDxf, downloadJson, downloadPng, downloadSvg, printDrawingSet, type SheetMeta } from "@/lib/design/export";
import { getLengthUnit } from "@/lib/design/units";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Export the current floor or the whole drawing set. */
export function ExportMenu({ plan, allPlans, project, client }: { plan: FloorPlan; allPlans: FloorPlan[]; project: string; client?: string | null }) {
  const meta = (): SheetMeta => ({ project, client, floor: plan.name, unit: getLengthUnit() });
  const run = async (fn: () => void | Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      toast.error("Export failed", { description: errorMessage(e) });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" title="Export the drawing">
          <Download /> <span className="sr-only min-[1800px]:not-sr-only">Export</span> <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>All floors ({allPlans.length})</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => run(() => printDrawingSet(allPlans, { project, client, unit: getLengthUnit() }))}>
          <Printer /> PDF drawing set (A3, one sheet per floor)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(() => downloadDxf(allPlans, project))}>
          <FileCode /> DXF for AutoCAD (layered, metres)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(() => downloadJson(allPlans, project))}>
          <FileDown /> Design backup (JSON)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>This floor – {plan.name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => run(() => downloadPng(plan, meta()))}>
          <ImageDown /> PNG image (A3 sheet, 200 dpi)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(() => downloadSvg(plan, meta()))}>
          <ImageDown /> SVG vector drawing
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
