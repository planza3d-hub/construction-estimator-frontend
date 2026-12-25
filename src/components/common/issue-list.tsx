import { AlertTriangle, CircleAlert, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Issue } from "@/lib/types";

const ICON = {
  error: { Icon: CircleAlert, cls: "text-danger" },
  warning: { Icon: AlertTriangle, cls: "text-warning" },
  info: { Icon: Info, cls: "text-info" },
} as const;

const ORDER = { error: 0, warning: 1, info: 2 } as const;

export function sortIssues(issues: Issue[]): Issue[] {
  return [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export function IssueCounts({ issues }: { issues: Issue[] }) {
  const e = issues.filter((i) => i.severity === "error").length;
  const w = issues.filter((i) => i.severity === "warning").length;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      {e > 0 && (
        <span className="inline-flex items-center gap-1">
          <CircleAlert className="size-3.5 text-danger" /> {e}
        </span>
      )}
      {w > 0 && (
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="size-3.5 text-warning" /> {w}
        </span>
      )}
    </span>
  );
}

export function IssueList({
  issues,
  onSelect,
  className,
  empty = "No issues found.",
  fieldLabel,
}: {
  issues: Issue[];
  onSelect?: (issue: Issue) => void;
  className?: string;
  empty?: string;
  fieldLabel?: (field: string) => string;
}) {
  if (issues.length === 0) return <p className="px-1 py-2 text-[13px] text-muted-foreground">{empty}</p>;
  return (
    <ul className={cn("space-y-1", className)}>
      {sortIssues(issues).map((issue, i) => {
        const { Icon, cls } = ICON[issue.severity] ?? ICON.info;
        const content = (
          <>
            <Icon className={cn("mt-0.5 size-4 shrink-0", cls)} aria-label={issue.severity} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-5">{issue.message}</span>
              {issue.field && (
                <span className="block truncate font-mono text-[11px] text-muted-foreground">
                  {fieldLabel ? fieldLabel(issue.field) : issue.field}
                </span>
              )}
            </span>
          </>
        );
        return (
          <li key={`${issue.code}-${i}`}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(issue)}
                className="flex w-full gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {content}
              </button>
            ) : (
              <div className="flex gap-2.5 px-2 py-1.5">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
