"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Layers } from "lucide-react";
import { usePlans } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { PlanEditor } from "@/components/editor/plan-editor";

export default function PlanEditorPage() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const plans = usePlans(id);

  if (plans.isPending) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] flex-col" aria-busy>
        <div className="flex h-12 items-center gap-3 border-b px-3">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="ml-auto h-8 w-48" />
        </div>
        <div className="flex flex-1">
          <Skeleton className="m-4 flex-1 rounded-xl" />
          <div className="hidden w-80 border-l p-4 lg:block">
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }
  if (plans.isError) {
    return <ErrorState error={plans.error} onRetry={() => plans.refetch()} title="Couldn't load the plan" className="flex-1" />;
  }
  const plan = plans.data.find((p) => p.id === planId);
  if (!plan) {
    return (
      <EmptyState
        className="flex-1"
        icon={<Layers />}
        title="Plan not found"
        description="It may have been deleted or belongs to another project."
        action={
          <Button asChild variant="outline">
            <Link href={`/projects/${id}/plans`}>
              <ArrowLeft /> Back to plans
            </Link>
          </Button>
        }
      />
    );
  }
  return <PlanEditor key={plan.id} projectId={id} initialPlan={plan} />;
}
