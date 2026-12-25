"use client";
// What the editor shows when the plan could not be saved, with a way out for each case.
import type { ReactNode } from "react";
import { ApiError, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";

export type SaveProblem =
  /** The floor no longer exists on the server. */
  | { kind: "missing" }
  /** Someone else saved it after it was opened here. */
  | { kind: "changed" }
  /** Server down or busy: worth trying again. */
  | { kind: "retry"; message: string }
  | { kind: "refused"; message: string };

export function saveProblem(e: unknown): SaveProblem {
  if (e instanceof ApiError) {
    if (e.status === 404) return { kind: "missing" };
    if (e.status === 409) return { kind: "changed" };
    if (e.isNetwork || e.status >= 500 || e.status === 429) return { kind: "retry", message: errorMessage(e) };
  }
  return { kind: "refused", message: errorMessage(e) };
}

export function SaveProblemBar({
  problem,
  busy,
  onRetry,
  onSaveAsNew,
  onKeepMine,
  onLoadTheirs,
}: {
  problem: SaveProblem;
  busy: boolean;
  onRetry: () => void;
  onSaveAsNew: () => void;
  onKeepMine: () => void;
  onLoadTheirs: () => void;
}) {
  const button = (label: string, onClick: () => void, primary = false) => (
    <Button key={label} size="sm" variant={primary ? "default" : "outline"} onClick={onClick} disabled={busy}>
      {label}
    </Button>
  );
  const view: Record<SaveProblem["kind"], { title: string; text: string; actions: ReactNode[] }> = {
    missing: {
      title: "This floor was deleted somewhere else",
      text: "Your drawing is still here. Save it as a new floor to keep it.",
      actions: [button("Save as a new floor", onSaveAsNew, true)],
    },
    changed: {
      title: "Someone else changed this floor while you were working",
      text: "Your latest changes are not saved yet. Choose which version to keep, or keep both.",
      actions: [button("Keep both", onSaveAsNew, true), button("Keep mine", onKeepMine), button("Use theirs", onLoadTheirs)],
    },
    retry: {
      title: "Not saved yet",
      text: `${"message" in problem ? problem.message : ""} Your changes are kept in this browser and saving is tried again every few seconds.`,
      actions: [button("Try now", onRetry, true)],
    },
    refused: {
      title: "This plan couldn't be saved",
      text: `${"message" in problem ? problem.message : ""} Your changes are kept in this browser.`,
      actions: [button("Try again", onRetry, true)],
    },
  };
  const v = view[problem.kind];
  return (
    <Callout tone={problem.kind === "retry" ? "warning" : "danger"} title={v.title} className="m-2 shrink-0" action={<div className="flex flex-wrap justify-end gap-2">{v.actions}</div>}>
      {v.text}
    </Callout>
  );
}
