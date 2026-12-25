"use client";
import * as React from "react";
import { Check, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const STAGES = [
  "Reading requirements",
  "Measuring floor plans",
  "Applying norms & IS coefficients",
  "Consolidating materials",
  "Pricing with current rates",
];

/** Staged progress while POST /estimates runs (the API is a single request). */
export function GeneratingCard() {
  const [stage, setStage] = React.useState(0);
  React.useEffect(() => {
    const t = window.setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 900);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Card className="overflow-hidden" aria-live="polite">
      <div className="h-1 w-full overflow-hidden bg-primary-soft">
        <div
          className="h-full bg-primary transition-[width] duration-700 ease-out"
          style={{ width: `${((stage + 1) / (STAGES.length + 1)) * 100}%` }}
        />
      </div>
      <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <div className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Loader2 className="size-5 animate-spin" />
        </div>
        <div className="flex-1">
          <p className="font-medium">Generating estimate…</p>
          <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {STAGES.map((s, i) => (
              <li
                key={s}
                className={cn(
                  "inline-flex items-center gap-1.5 text-xs transition-colors",
                  i < stage ? "text-foreground" : i === stage ? "font-medium text-primary" : "text-muted-foreground/60",
                )}
              >
                {i < stage ? <Check className="size-3 text-success" /> : <span className="size-1.5 rounded-full bg-current" />}
                {s}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}
