"use client";
// Building without a permit is the most expensive mistake of a project: said
// wherever work on site begins or goes on.
import Link from "next/link";
import { Stamp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { usePermitStatus } from "@/hooks/permit";
import { formatDate } from "@/lib/format";
import type { PermitStatus } from "@/lib/permit/types";

/** One short line for the way of a project. */
export function permitWord(p: PermitStatus | undefined) {
  if (!p) return "For the building permit";
  if (p.differs.length) return "Plans changed since";
  const w = { draft: "Drawings for the office", office: "The office is checking", query: "The office has questions", approved: "Granted", expired: "Has run out", rejected: "Refused", done: "Completed" };
  return w[p.state.now];
}

export function PermitNotice({ id, started }: { id: string; started: boolean }) {
  const p = usePermitStatus(id).data;
  if (!p || (p.may_build && !p.differs.length)) return null;
  const open = <Button asChild size="sm" variant="outline"><Link href={`/projects/${id}/approval${p.state.now === "draft" ? "" : "?view=office"}`}><Stamp /> Open the approval</Link></Button>;
  if (p.may_build)
    return <Callout tone="danger" title="The plans are not the approved ones any more" action={open}>Changed since set P{p.state.revision}: {p.differs.join(", ")}. Build as approved, or have the change approved first.</Callout>;
  return (
    <Callout tone={started ? "danger" : "warning"} title={started ? "Work goes on without a building permit" : "No building permit yet"} action={open}>
      {p.state.now === "expired" ? `The permit ran out on ${formatDate(p.state.valid_until)}. Have it renewed before work goes on.` : "Construction may start only after the office has approved the drawings. If the permit is there, record it."}
    </Callout>
  );
}
