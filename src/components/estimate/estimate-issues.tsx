"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { IssueList, sortIssues } from "@/components/common/issue-list";
import { fieldLabel } from "@/lib/intake";
import type { Estimate } from "@/lib/types";

/** Notes shown before "Show all". */
const FIRST = 2;

export function EstimateIssues({ estimate }: { estimate: Estimate }) {
  const [all, setAll] = React.useState(false);
  const errors = estimate.issues.filter((i) => i.severity === "error");
  const others = estimate.issues.filter((i) => i.severity !== "error");
  const notes = sortIssues([...errors, ...others]);
  const missing = estimate.missing_rates;
  if (estimate.issues.length === 0 && missing.length === 0) return null;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {missing.length > 0 && (
        <Callout
          tone="warning"
          title={`${missing.length} material${missing.length === 1 ? " has" : "s have"} no rate`}
          action={
            <Button asChild size="xs" variant="outline">
              <Link href="/rates">Add rates</Link>
            </Button>
          }
        >
          These are excluded from totals:{" "}
          {missing
            .slice(0, 6)
            .map((m) => m.name)
            .join(", ")}
          {missing.length > 6 && ` and ${missing.length - 6} more`}.
        </Callout>
      )}
      {(errors.length > 0 || others.length > 0) && (
        <Callout
          tone={errors.length > 0 ? "danger" : "info"}
          title={`${estimate.issues.length} note${estimate.issues.length === 1 ? "" : "s"} from the estimator`}
          className={missing.length === 0 ? "lg:col-span-2" : undefined}
        >
          <div className="-mx-2 mt-1">
            <IssueList issues={all ? notes : notes.slice(0, FIRST)} fieldLabel={fieldLabel} />
            {notes.length > FIRST && (
              <Button size="xs" variant="ghost" className="ml-1 mt-1" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? "Show fewer" : `Show all ${notes.length} notes`}
              </Button>
            )}
          </div>
        </Callout>
      )}
    </div>
  );
}
