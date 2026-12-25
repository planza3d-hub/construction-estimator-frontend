"use client";
import { AlertCircle, CheckCircle2, CircleDot, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatRelative } from "@/lib/format";

export type SaveState = "saved" | "unsaved" | "saving" | "error";

export function SaveStatus({ state, savedAt, className }: { state: SaveState; savedAt: string | null; className?: string }) {
  const map = {
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: "Saving…", cls: "text-muted-foreground" },
    unsaved: { icon: <CircleDot className="size-3.5 text-warning" />, text: "Unsaved changes", cls: "text-foreground" },
    error: { icon: <AlertCircle className="size-3.5 text-danger" />, text: "Save failed", cls: "text-danger" },
    saved: {
      icon: <CheckCircle2 className="size-3.5 text-success" />,
      text: savedAt ? `Saved ${formatRelative(savedAt)}` : "All changes saved",
      cls: "text-muted-foreground",
    },
  }[state];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", map.cls, className)} role="status" aria-live="polite">
      {map.icon}
      {map.text}
    </span>
  );
}
