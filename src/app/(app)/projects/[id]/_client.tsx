"use client";
import { useParams } from "next/navigation";
import { useProject } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { Skeleton } from "@/components/ui/skeleton";
import { NextStep } from "@/components/project/next-step";
import { ProjectOverview } from "@/components/project/overview";

export default function ProjectOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const project = useProject(id);
  return (
    <PageContainer>
      {project.data ? (
        <>
          <NextStep project={project.data} />
          <ProjectOverview project={project.data} />
        </>
      ) : project.isPending ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <Skeleton className="h-80 rounded-xl xl:col-span-2" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      ) : null}
    </PageContainer>
  );
}
