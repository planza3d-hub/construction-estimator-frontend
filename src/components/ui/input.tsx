import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1 text-sm shadow-xs transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20 file:border-0 file:bg-transparent file:text-sm file:font-medium";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input ref={ref} type={type} className={cn(inputClass, className)} {...props} />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(inputClass, "min-h-20 py-2", className)} {...props} />
));
Textarea.displayName = "Textarea";

/** Input with a trailing unit adornment ("m", "mm", "%", "₹"). */
export const InputWithUnit = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { unit: React.ReactNode; prefix?: React.ReactNode }
>(({ className, unit, prefix, ...props }, ref) => (
  <div className={cn("relative flex items-center", className)}>
    {prefix && (
      <span className="pointer-events-none absolute left-3 text-sm text-muted-foreground">{prefix}</span>
    )}
    <input
      ref={ref}
      className={cn(inputClass, "tabular pr-12", prefix ? "pl-7" : undefined)}
      {...props}
    />
    <span className="pointer-events-none absolute right-3 text-xs font-medium text-muted-foreground">
      {unit}
    </span>
  </div>
));
InputWithUnit.displayName = "InputWithUnit";
