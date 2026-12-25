"use client";
import * as React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WizardStepDef } from "@/lib/intake";

export interface StepStatus {
  errors: number;
  warnings: number;
  complete: boolean;
}

/** Vertical stepper on desktop, horizontal scroller on small screens. */
export function Stepper({
  steps,
  current,
  status,
  onSelect,
}: {
  steps: WizardStepDef[];
  current: number;
  status: StepStatus[];
  onSelect: (index: number) => void;
}) {
  const activeRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);

  return (
    <nav aria-label="Requirement steps">
      <ol className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:px-0 lg:pb-0">
        {steps.map((s, i) => {
          const st = status[i] ?? { errors: 0, warnings: 0, complete: false };
          const active = i === current;
          const isLast = i === steps.length - 1;
          return (
            <li key={s.id} className="relative shrink-0 lg:shrink">
              {!isLast && (
                <span
                  className={cn(
                    "absolute left-[19px] top-9 hidden h-[calc(100%-24px)] w-px lg:block",
                    st.complete && st.errors === 0 ? "bg-primary/50" : "bg-border",
                  )}
                  aria-hidden
                />
              )}
              <button
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => onSelect(i)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:items-start",
                  active ? "bg-card shadow-sm ring-1 ring-border" : "hover:bg-accent/60",
                )}
              >
                <span
                  className={cn(
                    "relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular transition",
                    st.errors > 0
                      ? "border-danger bg-danger-soft text-danger"
                      : active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                        : st.complete
                          ? "border-primary/60 bg-primary-soft text-primary-soft-foreground"
                          : "border-input bg-card text-muted-foreground",
                  )}
                >
                  {st.errors > 0 ? (
                    <AlertTriangle className="size-3" />
                  ) : st.complete && !active ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : s.id === "review" ? (
                    "✓"
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0 pr-1">
                  <span className={cn("block whitespace-nowrap text-[13px] font-medium", !active && "text-muted-foreground group-hover:text-foreground")}>
                    {s.title}
                  </span>
                  <span className="hidden text-xs text-muted-foreground lg:block">{s.description}</span>
                </span>
                {(st.errors > 0 || st.warnings > 0) && (
                  <span
                    className={cn(
                      "ml-auto rounded-full px-1.5 text-[10px] font-semibold leading-4 tabular",
                      st.errors > 0 ? "bg-danger text-white" : "bg-warning-soft text-warning-soft-foreground",
                    )}
                    aria-label={st.errors > 0 ? `${st.errors} errors` : `${st.warnings} warnings`}
                  >
                    {st.errors > 0 ? st.errors : st.warnings}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
