import { Badge } from "@/components/ui/badge";
import type { Confidence, ProjectStatus } from "@/lib/types";

const STATUS: Record<ProjectStatus, { label: string; variant: "neutral" | "info" | "success" | "warning" }> = {
  draft: { label: "Draft", variant: "neutral" },
  in_review: { label: "In review", variant: "info" },
  approved: { label: "Approved", variant: "success" },
  archived: { label: "Archived", variant: "neutral" },
};

export function statusLabel(s: ProjectStatus): string {
  return STATUS[s]?.label ?? s;
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const s = STATUS[status] ?? { label: status, variant: "neutral" as const };
  return (
    <Badge variant={s.variant} dot className={status === "archived" ? "opacity-70" : undefined}>
      {s.label}
    </Badge>
  );
}

const CONF: Record<Confidence, { label: string; variant: "success" | "primary" | "warning" | "neutral"; hint: string }> = {
  measured: { label: "Measured", variant: "success", hint: "Taken off the drawn plan geometry" },
  derived: { label: "Derived", variant: "primary", hint: "Computed from measured quantities using norms" },
  estimated: { label: "Estimated", variant: "warning", hint: "Based on typical ratios for this building type" },
  indicative: { label: "Indicative", variant: "neutral", hint: "Rough allowance – verify before procurement" },
};

export function ConfidenceChip({ value }: { value: Confidence }) {
  const c = CONF[value] ?? { label: value, variant: "neutral" as const, hint: "" };
  return (
    <Badge variant={c.variant} title={c.hint}>
      {c.label}
    </Badge>
  );
}
