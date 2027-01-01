"use client";
import Link from "next/link";
import { Layers, MapPin } from "lucide-react";
import { formatINRCompact, formatRelative } from "@/lib/format";
import { may, useAuth } from "@/lib/auth";
import type { ProjectSummary } from "@/lib/types";
import { ProjectModel } from "@/components/common/home-model";
import { StatusBadge } from "@/components/common/status-badge";

/** A project with its own building. `to`: where the card leads. */
export function ProjectCard({ project: p, typeLabel, to = "projects" }: { project: ProjectSummary; typeLabel: string; to?: "projects" | "design" }) {
  const cost = may(useAuth().user, "see_cost");
  return (
    <Link
      href={`/${to}/${p.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border bg-card transition duration-150 hover:border-foreground/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="model-stage relative block h-48 overflow-hidden border-b">
        <ProjectModel id={p.id} name={p.name} className="absolute inset-x-5 bottom-3 top-8" />
        <span className="absolute right-3 top-3"><StatusBadge status={p.status} /></span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-display text-lg font-bold tracking-tight">{p.name}</span>
          {cost && p.latest_total && <span className="tabular shrink-0 font-semibold">{formatINRCompact(p.latest_total)}</span>}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">{p.client_name || typeLabel}</span>
        <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {p.city && <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {p.city}</span>}
          {p.floors !== null && <span className="inline-flex items-center gap-1"><Layers className="size-3" /> {p.floors} {p.floors === 1 ? "floor" : "floors"}</span>}
          <span className="ml-auto">{formatRelative(p.updated_at)}</span>
        </span>
      </span>
    </Link>
  );
}
