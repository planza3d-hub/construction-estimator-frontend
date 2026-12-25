"use client";
import { useEstimateProblem } from "@/hooks/use-estimate-problem";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Calculator, FileDown, FileSpreadsheet, GitCompareArrows, PencilRuler, Sparkles } from "lucide-react";
import { canEdit, useAuth } from "@/lib/auth";
import { formatDateTime, formatINRCompact } from "@/lib/format";
import { useEstimate, useEstimates, useGenerateEstimate, useProject } from "@/hooks/queries";
import { safeFilename, useExportEstimate } from "@/hooks/use-export";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Callout } from "@/components/ui/callout";
import { isOutdated } from "@/lib/estimate-status";
import { EstimateView } from "./estimate-view";
import { GeneratingCard } from "./generating-card";

export function EstimateWorkspace({ projectId }: { projectId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();
  const project = useProject(projectId);
  const list = useEstimates(projectId);
  // Plans and requirements are edited on other pages: ask for the current state.
  const { refetch: refetchProject } = project;
  React.useEffect(() => {
    void refetchProject();
  }, [refetchProject]);
  const generate = useGenerateEstimate(projectId);
  const showProblem = useEstimateProblem(projectId);
  const { exportXlsx, exporting } = useExportEstimate();
  const [label, setLabel] = React.useState("");
  const [labelOpen, setLabelOpen] = React.useState(false);

  const revParam = params.get("rev");
  const selectedId = revParam ?? list.data?.[0]?.id ?? null;
  const estimate = useEstimate(selectedId);
  const summaries = list.data ?? [];
  const selected = summaries.find((s) => s.id === selectedId);
  const editable = canEdit(user);

  const select = (id: string) => router.replace(`${pathname}?rev=${id}`, { scroll: false });

  const onGenerate = () => {
    setLabelOpen(false);
    generate.mutate(label.trim() || undefined, {
      onSuccess: (est) => {
        setLabel("");
        toast.success(`Revision ${est.revision} generated`);
        select(est.id);
      },
      onError: (e) => showProblem(e),
    });
  };

  const generateButton = editable && (
    <Popover open={labelOpen} onOpenChange={setLabelOpen}>
      <PopoverTrigger asChild>
        <Button loading={generate.isPending}>
          {!generate.isPending && <Sparkles />} {summaries.length ? "New revision" : "Generate estimate"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onGenerate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="rev-label">Revision label</Label>
            <Input
              id="rev-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. After client changes"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">Optional. Uses the saved requirements and plans.</p>
          </div>
          <Button type="submit" className="w-full">
            <Sparkles /> Generate
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );

  if (list.isPending) return <EstimateSkeleton />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />;

  if (summaries.length === 0) {
    return generate.isPending ? (
      <GeneratingCard />
    ) : (
      <Card>
        <EmptyState
          icon={<Calculator />}
          title="No estimate yet"
          description="Complete the requirements and draw or import at least one floor plan, then generate a full material count and cost estimate."
          action={
            <>
              <Button asChild variant="outline">
                <Link href={`/projects/${projectId}/requirements`}>Review requirements</Link>
              </Button>
              {generateButton}
            </>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Select
            aria-label="Revision"
            className="sm:w-96"
            value={selectedId}
            onChange={(v) => v && select(v)}
            options={summaries.map((s) => ({
              value: s.id,
              label: `R${s.revision}${s.label ? ` · ${s.label}` : ""} — ${formatINRCompact(s.grand_total)} · ${formatDateTime(s.created_at)}`,
            }))}
          />
          {selected && summaries[0]?.id === selected.id && (
            <span className="hidden rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success-soft-foreground sm:inline">
              Latest
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" disabled={summaries.length < 2}>
            <Link
              href={
                summaries.length >= 2
                  ? `/projects/${projectId}/estimate/compare?a=${summaries[1].id}&b=${summaries[0].id}`
                  : "#"
              }
              aria-disabled={summaries.length < 2}
              className={summaries.length < 2 ? "pointer-events-none opacity-50" : undefined}
            >
              <GitCompareArrows /> Compare
            </Link>
          </Button>
          <Button
            variant="outline"
            loading={exporting}
            disabled={!selected}
            onClick={() =>
              selected &&
              exportXlsx(selected.id, `${safeFilename(project.data?.name ?? "estimate")}-R${selected.revision}`)
            }
          >
            <FileSpreadsheet /> Export Excel
          </Button>
          <Button asChild variant="outline">
            <Link href={`/design/${projectId}`}>
              <PencilRuler /> Edit design
            </Link>
          </Button>
          <Button
            disabled={!selected}
            className="bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md hover:opacity-95"
            onClick={() => selected && window.open(`/report/${projectId}/${selected.id}?print=1`, "_blank", "noopener")}
            title="Open the presentation report and save it as PDF"
          >
            <FileDown /> PDF report
          </Button>
          {generateButton}
        </div>
      </div>

      {generate.isPending && <GeneratingCard />}

      {!generate.isPending && isOutdated(project.data, summaries[0]) && (
        <Callout
          tone="warning"
          title="The project was changed after this BOQ was calculated"
          action={
            editable && (
              <Button size="sm" onClick={onGenerate}>
                <Calculator /> Calculate again
              </Button>
            )
          }
        >
          The figures below don&apos;t include the latest plan or requirement changes. The current revision is kept.
        </Callout>
      )}

      {estimate.isPending ? (
        <EstimateSkeleton bare />
      ) : estimate.isError ? (
        <ErrorState error={estimate.error} onRetry={() => estimate.refetch()} />
      ) : (
        <EstimateView estimate={estimate.data} />
      )}
    </div>
  );
}

function EstimateSkeleton({ bare }: { bare?: boolean }) {
  return (
    <div className="space-y-6" aria-busy>
      {!bare && <Skeleton className="h-9 w-96 max-w-full" />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[116px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Skeleton className="h-72 rounded-xl xl:col-span-2" />
        <Skeleton className="h-72 rounded-xl xl:col-span-3" />
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
