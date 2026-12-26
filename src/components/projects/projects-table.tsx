"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatINR, formatINRCompact, formatRelative } from "@/lib/format";
import { may, useAuth } from "@/lib/auth";
import type { ProjectSummary } from "@/lib/types";
import { useOptionLabel } from "@/hooks/queries";
import { SortableTH, Table, TableContainer, TBody, TD, TH, THead, TR, type SortDir } from "@/components/ui/table";
import { StatusBadge } from "@/components/common/status-badge";

export type ProjectSortKey = "name" | "city" | "floors" | "latest_total" | "updated_at";

export function ProjectsTable({
  projects,
  sort,
  onSort,
  compact,
}: {
  projects: ProjectSummary[];
  sort?: { key: ProjectSortKey; dir: SortDir } | null;
  onSort?: (k: ProjectSortKey) => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const label = useOptionLabel();
  const cost = may(useAuth().user, "see_cost");
  const head = (text: string, key: ProjectSortKey, numeric?: boolean) =>
    onSort ? (
      <SortableTH label={text} sortKey={key} sort={sort ?? null} onSort={onSort} numeric={numeric} />
    ) : (
      <TH numeric={numeric}>{text}</TH>
    );
  return (
    <TableContainer>
      <Table className="min-w-[760px]">
        <THead>
          <tr>
            {head("Project", "name")}
            <TH>Status</TH>
            {head("Location", "city")}
            {!compact && <TH>Type</TH>}
            {!compact && head("Floors", "floors", true)}
            {cost && head("Latest total", "latest_total", true)}
            {head("Updated", "updated_at", true)}
          </tr>
        </THead>
        <TBody>
          {projects.map((p) => (
            <TR key={p.id} className="cursor-pointer" onClick={() => router.push(`/projects/${p.id}`)}>
              <TD>
                <Link
                  href={`/projects/${p.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {p.name}
                </Link>
                <p className="text-xs text-muted-foreground">{p.client_name || "—"}</p>
              </TD>
              <TD>
                <StatusBadge status={p.status} />
              </TD>
              <TD className="text-muted-foreground">
                {p.city ? `${p.city}${p.state_code ? `, ${p.state_code}` : ""}` : "—"}
              </TD>
              {!compact && <TD className="text-muted-foreground">{p.subtype ? label("property_subtype", p.subtype) : "—"}</TD>}
              {!compact && <TD numeric>{p.floors ?? "—"}</TD>}
              {cost && <TD numeric className="font-medium" title={p.latest_total ? formatINR(p.latest_total) : undefined}>
                {p.latest_total ? formatINRCompact(p.latest_total) : <span className="font-normal text-muted-foreground">Not estimated</span>}
              </TD>}
              <TD numeric className="text-muted-foreground">
                {formatRelative(p.updated_at)}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </TableContainer>
  );
}
