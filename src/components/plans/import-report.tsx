import { Layers } from "lucide-react";
import type { DrawingInfo, DrawingStatus, ImportReport, LayerRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { IssueList } from "@/components/common/issue-list";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatIndian } from "@/lib/format";

const ROLE_VARIANT: Record<LayerRole, "primary" | "info" | "success" | "neutral" | "outline" | "warning"> = {
  wall: "primary",
  door: "info",
  window: "info",
  column: "warning",
  room: "success",
  text: "outline",
  ignored: "neutral",
};

const STATUS: Record<DrawingStatus, { label: string; variant: "success" | "neutral" | "outline" | "warning" }> = {
  imported: { label: "Imported", variant: "success" },
  duplicate: { label: "Copy", variant: "neutral" },
  not_floor_plan: { label: "Not a floor plan", variant: "outline" },
  not_selected: { label: "Not imported", variant: "outline" },
};

function drawingTitle(d: DrawingInfo) {
  return d.label ?? `Drawing ${d.index}`;
}

/** The separate drawings found in the file, and which became floors. */
export function DrawingsFound({
  drawings,
  onChoose,
  busy,
}: {
  drawings: DrawingInfo[];
  onChoose?: (index: number) => void;
  busy?: boolean;
}) {
  if (drawings.length < 2) return null;
  return (
    <div className="rounded-lg border">
      <div className="flex items-center gap-2 border-b px-3 py-2 text-[13px] font-medium">
        <Layers className="size-4 text-primary" />
        {drawings.length} drawings found in this file
      </div>
      <ul className="divide-y">
        {drawings.map((d) => (
          <li key={d.index} className="flex items-center gap-3 px-3 py-2 text-[13px]">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[11px] font-semibold tabular-nums">{d.index}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{drawingTitle(d)}</p>
              <p className="text-[11px] text-muted-foreground">
                {formatIndian(d.width_m, 2)} × {formatIndian(d.depth_m, 2)} m
                {d.status === "imported" && ` · ${d.rooms} room${d.rooms === 1 ? "" : "s"}`}
                {d.duplicate_of && ` · same layout as drawing ${d.duplicate_of}`}
              </p>
            </div>
            <Badge variant={STATUS[d.status].variant}>{STATUS[d.status].label}</Badge>
            {onChoose && d.status !== "imported" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onChoose(d.index)}>
                Use this one
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ImportReportView({ report, hideDrawings }: { report: ImportReport; hideDrawings?: boolean }) {
  const pdf = report.detected_unit?.startsWith("pdf ");
  const counts = [
    { label: "Walls", value: report.walls },
    { label: "Openings", value: report.openings },
    { label: "Rooms", value: report.rooms },
    { label: "Columns", value: report.columns },
  ];
  const layers = [...report.layers].sort((a, b) => (a.role === "ignored" ? 1 : 0) - (b.role === "ignored" ? 1 : 0) || b.entities - a.entities);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {pdf ? (
          <>
            <span className="text-muted-foreground">Drawing scale</span>
            <Badge variant="primary">{report.detected_unit!.slice(4)}</Badge>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">Detected unit</span>
            <Badge variant="primary">{report.detected_unit ?? "unknown"}</Badge>
            <span className="text-muted-foreground">· 1 drawing unit = {formatIndian(report.scale_to_m, 4)} m</span>
          </>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {counts.map((c) => (
          <div key={c.label} className="rounded-lg border bg-muted/40 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">{c.label}</p>
            <p className="text-lg font-semibold">{c.value}</p>
          </div>
        ))}
      </div>
      {!hideDrawings && report.drawings && <DrawingsFound drawings={report.drawings} />}
      {report.issues.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Please check</p>
          <IssueList issues={report.issues} />
        </div>
      )}
      {layers.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-[13px] font-medium text-muted-foreground hover:text-foreground">How the {layers.length} drawing layers were read</summary>
          <TableContainer className="mt-2 max-h-52 rounded-lg border">
            <Table>
              <THead>
                <tr>
                  <TH>Layer</TH>
                  <TH numeric>Entities</TH>
                  <TH>Role</TH>
                </tr>
              </THead>
              <TBody>
                {layers.map((l) => (
                  <TR key={l.name} className={l.role === "ignored" ? "opacity-60" : undefined}>
                    <TD className="max-w-48 truncate font-mono text-xs">{l.name}</TD>
                    <TD numeric>{l.entities}</TD>
                    <TD>
                      <Badge variant={ROLE_VARIANT[l.role] ?? "neutral"}>{l.role}</Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        </details>
      )}
    </div>
  );
}
