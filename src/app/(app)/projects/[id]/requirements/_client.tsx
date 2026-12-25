"use client";
import { useParams } from "next/navigation";
import { useProject } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { IntakeWizard } from "@/components/wizard/intake-wizard";

export default function RequirementsPage() {
  const { id } = useParams<{ id: string }>();
  const project = useProject(id);

  return (
    <PageContainer>
      {project.isLoading ? (
        <WizardSkeleton />
      ) : project.isError || !project.data ? (
        <Card>
          <ErrorState error={project.error} onRetry={() => project.refetch()} />
        </Card>
      ) : (
        <IntakeWizard key={project.data.id} project={project.data} />
      )}
    </PageContainer>
  );
}

function WizardSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[248px_1fr]">
        <div className="space-y-2">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
        <Skeleton className="h-[520px] w-full rounded-xl" />
      </div>
    </div>
  );
}
