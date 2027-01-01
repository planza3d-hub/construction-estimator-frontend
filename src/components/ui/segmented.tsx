"use client";
import * as React from "react";
import { ToggleGroup as TG } from "radix-ui";
import { cn } from "@/lib/utils";

/** Single-choice segmented control (e.g. m² / sqft). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "sm",
  "aria-label": ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; icon?: React.ReactNode }[];
  className?: string;
  size?: "sm" | "xs";
  "aria-label"?: string;
}) {
  return (
    <TG.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={ariaLabel}
      className={cn("inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((o) => (
        <TG.Item
          key={o.value}
          value={o.value}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-brand data-[state=on]:font-semibold data-[state=on]:text-brand-foreground [&_svg]:size-3.5",
            size === "sm" ? "h-7 px-2.5 text-xs" : "h-6 px-2 text-[11px]",
          )}
        >
          {o.icon}
          {o.label}
        </TG.Item>
      ))}
    </TG.Root>
  );
}
