"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { tokenStore } from "@/lib/api";
import { useEstimate, usePlans, useProject } from "@/hooks/queries";
import { ErrorState } from "@/components/ui/states";
import { BoqReport } from "@/components/report/boq-report";

export default function ReportPage() {
  const { id, estimateId } = useParams<{ id: string; estimateId: string }>();
  const search = useSearchParams();
  const signedIn = React.useSyncExternalStore(
    () => () => {},
    () => !!tokenStore.get(),
    () => true,
  );
  const project = useProject(signedIn ? id : "");
  const plans = usePlans(signedIn ? id : "");
  const estimate = useEstimate(signedIn ? estimateId : null);

  if (!signedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm">
        <Link className="text-primary underline" href={`/login?next=${encodeURIComponent(`/report/${id}/${estimateId}`)}`}>
          Sign in to open this report
        </Link>
      </div>
    );
  }
  const err = project.error ?? plans.error ?? estimate.error;
  if (err) return <ErrorState error={err} title="Couldn't load the report" className="min-h-screen" />;
  if (!project.data || !plans.data || !estimate.data) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Preparing the report…
      </div>
    );
  }
  return <BoqReport project={project.data} plans={plans.data} estimate={estimate.data} autoPrint={search.get("print") === "1"} />;
}
