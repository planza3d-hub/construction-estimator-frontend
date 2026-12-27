"use client";
import * as React from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import { FolderX } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useProject } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { ProjectHeader, ProjectHeaderSkeleton } from "@/components/project/project-header";
import { ProjectTabs } from "@/components/project/project-tabs";

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const project = useProject(id);
  const name = project.data?.name;
  // the project's name in the browser tab, so several open projects can be told apart
  React.useEffect(() => {
    if (!name) return;
    const show = () => {
      if (!document.title.startsWith(name)) document.title = `${name} · ${document.title}`;
    };
    show();
    const watch = new MutationObserver(show);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [name, pathname]);

  // The plan editor takes over the whole main area.
  if (/\/plans\/[^/]+$/.test(pathname)) return <>{children}</>;

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b bg-card/40">
        <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
          {project.isPending ? (
            <ProjectHeaderSkeleton />
          ) : project.isError ? (
            project.error instanceof ApiError && project.error.status === 404 ? (
              <EmptyState
                icon={<FolderX />}
                title="Project not found"
                description="It may have been deleted, or you don't have access to it."
                action={
                  <Button asChild variant="outline">
                    <Link href="/projects">Back to projects</Link>
                  </Button>
                }
              />
            ) : (
              <ErrorState error={project.error} onRetry={() => project.refetch()} />
            )
          ) : (
            <ProjectHeader project={project.data} />
          )}
          {/* no sections for a project that could not be opened */}
          <div className={project.isError ? "pb-6" : "mt-5"}>{!project.isError && <ProjectTabs projectId={id} />}</div>
        </div>
      </div>
      {project.isError ? null : children}
    </div>
  );
}
