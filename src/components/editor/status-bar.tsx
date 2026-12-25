import type { FloorPlan, Point } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TOOLS, type ToolId } from "./tools";

const EXTRA_HINTS: Partial<Record<ToolId, string>> = {
  place: "Click to place · R rotates 90° · Esc cancels",
};

export function StatusBar({
  plan,
  cursor,
  zoomPct,
  dirty,
  tool,
  saving,
  autosave,
  in3d,
}: {
  plan: FloorPlan;
  cursor: Point | null;
  zoomPct: number;
  dirty: boolean;
  tool: ToolId;
  saving?: boolean;
  autosave?: boolean;
  /** Drawing tools, cursor and zoom belong to the 2D sheet only. */
  in3d?: boolean;
}) {
  const hint = TOOLS.find((t) => t.id === tool)?.hint ?? EXTRA_HINTS[tool];
  const objects = plan.objects?.length ?? 0;
  return (
    <div className="flex h-8 shrink-0 items-center gap-4 border-t bg-card px-3 text-[11px] text-muted-foreground">
      {!in3d && <span className="tabular w-36 shrink-0">{cursor ? `X ${cursor.x.toFixed(2)}  Y ${cursor.y.toFixed(2)} m` : "X —  Y —"}</span>}
      {!in3d && <span className="tabular shrink-0">{zoomPct}%</span>}
      <span className="hidden shrink-0 sm:inline">
        {plan.walls.length} walls · {plan.openings.length} openings · {plan.rooms.length} rooms
        {objects > 0 ? ` · ${objects} items` : ` · ${plan.columns.length} columns`}
      </span>
      <span className="hidden min-w-0 flex-1 truncate md:inline" title={in3d ? undefined : hint}>{!in3d && hint}</span>
      <span className="ml-auto flex shrink-0 items-center gap-1.5" aria-live="polite">
        <span className={cn("size-2 rounded-full", saving ? "animate-pulse bg-primary" : dirty ? "bg-warning" : "bg-success")} aria-hidden />
        {saving ? "Saving…" : dirty ? (autosave ? "Changes pending" : "Unsaved changes") : "All changes saved"}
      </span>
    </div>
  );
}
