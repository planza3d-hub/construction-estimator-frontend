import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

/** Label + control + hint/error, consistent spacing everywhere. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  warning,
  className,
  children,
  optional,
  aside,
}: {
  label?: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string | null;
  warning?: string | null;
  className?: string;
  children: React.ReactNode;
  optional?: boolean;
  aside?: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {(label || aside) && (
        <div className="flex min-h-4 items-center justify-between gap-2">
          {label && (
            <Label htmlFor={htmlFor}>
              {label}
              {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
            </Label>
          )}
          {aside}
        </div>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : warning ? (
        <p className="text-xs font-medium text-warning-soft-foreground">{warning}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
