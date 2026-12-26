"use client";
import * as React from "react";
import { Flame } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { HEAT, SOURCE, heat, sourceColor } from "@/lib/marketing/words";
import type { Lead, Source } from "@/lib/marketing/types";
import { cn } from "@/lib/utils";

export function SourceName({ source, className }: { source: Source; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: sourceColor(source) }} aria-hidden />
      {SOURCE[source] ?? source}
    </span>
  );
}

export function ScoreBadge({ lead }: { lead: Pick<Lead, "score" | "why"> }) {
  const h = heat(lead.score);
  return (
    <Tooltip
      content={
        <span className="block max-w-56 py-0.5">
          <span className="block font-semibold">{lead.score} of 100</span>
          {(lead.why.length ? lead.why : ["Nothing known yet"]).map((w) => (
            <span key={w} className="block font-normal">{w}</span>
          ))}
        </span>
      }
    >
      <span tabIndex={0} className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Badge variant={HEAT[h].variant}>
          {h === "hot" && <Flame />}
          {HEAT[h].label}
          <span className="tabular font-normal opacity-80">{lead.score}</span>
        </Badge>
      </span>
    </Tooltip>
  );
}

export async function copy(text: string, what = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(what);
  } catch {
    toast.error("The browser did not allow copying. Select the text and press Ctrl+C.");
  }
}

/** Shows {{fields}} of a template as small marks. */
export function FieldText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("whitespace-pre-wrap break-words", className)}>
      {text.split(/(\{\{\s*\w+\s*\}\})/g).map((p, i) =>
        p.startsWith("{{") ? (
          <span key={i} className="rounded bg-primary-soft px-0.5 text-primary-soft-foreground">{p.replace(/[{}\s]/g, "").replace(/_/g, " ")}</span>
        ) : (
          p
        ),
      )}
    </span>
  );
}
