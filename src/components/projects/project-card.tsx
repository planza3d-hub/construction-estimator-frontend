"use client";
import Link from "next/link";
import { Building2, Layers, MapPin } from "lucide-react";
import { formatINRCompact, formatRelative } from "@/lib/format";
import { may, useAuth } from "@/lib/auth";
import type { ProjectSummary } from "@/lib/types";
import { StatusBadge } from "@/components/common/status-badge";

export function ProjectCard({ project: p, typeLabel }: { project: ProjectSummary; typeLabel: string }) {
  const cost = may(useAuth().user, "see_cost");
  return (
    <Link
      href={`/projects/${p.id}`}
      className="group flex flex-col rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground transition group-hover:scale-105">
          <Building2 className="size-5" />
        </span>
        <StatusBadge status={p.status} />
      </div>
      <p className="mt-4 truncate font-semibold tracking-tight">{p.name}</p>
      <p className="truncate text-[13px] text-muted-foreground">{p.client_name || "No client"}</p>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3" /> {p.city ?? "—"}
        </span>
        {p.floors !== null && (
          <span className="inline-flex items-center gap-1">
            <Layers className="size-3" /> {p.floors} floors
          </span>
        )}
        {p.subtype && <span>{typeLabel}</span>}
      </div>
      <div className="mt-5 flex items-end justify-between border-t pt-4">
        {cost && <div>
          <p className="text-[11px] text-muted-foreground">Latest total</p>
          <p className="text-lg font-semibold tracking-tight">{p.latest_total ? formatINRCompact(p.latest_total) : "—"}</p>
        </div>}
        <p className="text-[11px] text-muted-foreground">{formatRelative(p.updated_at)}</p>
      </div>
    </Link>
  );
}
