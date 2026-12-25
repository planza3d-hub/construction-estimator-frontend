"use client";
import * as React from "react";
import { Activity, CheckCircle2, CircleAlert } from "lucide-react";
import type { AnalyzeResponse, Issue, WallKind } from "@/lib/types";
import { WALL_KINDS } from "@/lib/types";
import { formatArea, formatIndian, formatLength } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { IssueList } from "@/components/common/issue-list";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular text-right font-medium">{value}</span>
    </div>
  );
}

export function AnalysisPanel({
  result,
  loading,
  error,
  stale,
  onAnalyze,
  onSelectIssue,
}: {
  result: AnalyzeResponse | null;
  loading: boolean;
  error: unknown;
  stale: boolean;
  onAnalyze: () => void;
  onSelectIssue: (issue: Issue) => void;
}) {
  if (loading && !result) {
    return (
      <div className="space-y-3 p-4" aria-busy>
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    );
  }
  if (error && !result) return <ErrorState compact error={error} onRetry={onAnalyze} />;
  if (!result) {
    return (
      <EmptyState
        compact
        icon={<Activity />}
        title="No analysis yet"
        description="Analyze computes carpet area, built-up area, wall lengths and flags geometry problems."
        action={
          <Button size="sm" onClick={onAnalyze}>
            Analyze plan
          </Button>
        }
      />
    );
  }

  const m = result.metrics;
  const byKind = new Map<WallKind, { gross: number; net: number; count: number }>();
  for (const w of m.walls) {
    const cur = byKind.get(w.kind) ?? { gross: 0, net: 0, count: 0 };
    byKind.set(w.kind, { gross: cur.gross + w.gross_length, net: cur.net + w.net_length, count: cur.count + 1 });
  }

  return (
    <div className="divide-y">
      {stale && (
        <div className="flex items-center justify-between gap-2 bg-warning-soft px-4 py-2 text-xs text-warning-soft-foreground">
          Plan changed since this analysis.
          <Button size="xs" variant="outline" onClick={onAnalyze} loading={loading}>
            Re-run
          </Button>
        </div>
      )}
      <section className="p-4">
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Areas</h3>
        <Row label="Carpet area" value={formatArea(m.carpet_area)} />
        <Row label="Built-up area" value={formatArea(m.built_up_area)} />
        <Row label="Wall footprint" value={formatArea(m.wall_footprint_area, { sqft: false })} />
      </section>
      <section className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Envelope</h3>
          {m.envelope_closed ? (
            <Badge variant="success">
              <CheckCircle2 /> Closed
            </Badge>
          ) : (
            <Badge variant="danger">
              <CircleAlert /> Open
            </Badge>
          )}
        </div>
        <Row label="External centre-line" value={formatLength(m.external_centerline)} />
        <Row label="External face length" value={formatLength(m.external_face_length)} />
        <Row label="External thickness" value={`${formatIndian(m.external_thickness * 1000, 0)} mm`} />
      </section>
      <section className="p-4">
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Wall lengths</h3>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11px] text-muted-foreground">
              <th className="py-1 font-medium">Kind</th>
              <th className="py-1 text-right font-medium">Gross</th>
              <th className="py-1 text-right font-medium">Net</th>
            </tr>
          </thead>
          <tbody>
            {WALL_KINDS.filter((k) => byKind.has(k)).map((k) => {
              const v = byKind.get(k)!;
              return (
                <tr key={k}>
                  <td className="py-1">
                    {humanize(k)} <span className="text-xs text-muted-foreground">×{v.count}</span>
                  </td>
                  <td className="tabular py-1 text-right">{formatLength(v.gross)}</td>
                  <td className="tabular py-1 text-right font-medium">{formatLength(v.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      {m.rooms.length > 0 && (
        <section className="p-4">
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Rooms</h3>
          {m.rooms.map((r) => (
            <Row key={r.id} label={r.name || humanize(r.kind)} value={`${formatIndian(r.area, 2)} m²`} />
          ))}
        </section>
      )}
      <section className="p-4">
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Issues · {result.issues.length}
        </h3>
        <IssueList issues={result.issues} onSelect={onSelectIssue} empty="No geometry issues found." />
      </section>
    </div>
  );
}
