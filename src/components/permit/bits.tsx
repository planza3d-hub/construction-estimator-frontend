"use client";
import * as React from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, XCircle } from "lucide-react";
import { Input, InputWithUnit } from "@/components/ui/input";
import type { Check, CheckStatus, Facts } from "@/lib/permit/types";
import { cn } from "@/lib/utils";

export type Unit = "m" | "ft";
const FT = 0.3048;

/** Metres in, metres out; typed in metres or feet. */
export function Length({ value, onChange, unit = "m", digits = 2, label, ...p }: { value: number | null | undefined; onChange: (v: number | null) => void; unit?: Unit | "m²" | "%" | "°" | "kV" | "litres" | ""; digits?: number; label?: string; id?: string; placeholder?: string; disabled?: boolean; className?: string }) {
  const k = unit === "ft" ? FT : 1;
  const show = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number((v / k).toFixed(digits))));
  const [text, setText] = React.useState<string | null>(null);
  const bad = text !== null && text.trim() !== "" && !Number.isFinite(Number(text.replace(",", ".")));
  const field = {
    ...p,
    inputMode: "decimal" as const,
    "aria-label": label,
    "aria-invalid": bad || undefined,
    value: text ?? show(value),
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      setText(show(value));
      e.currentTarget.select();
    },
    onBlur: () => setText(null),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setText(e.target.value);
      const t = e.target.value.trim().replace(",", ".");
      if (!t) onChange(null);
      else if (Number.isFinite(Number(t))) onChange(Math.round(Number(t) * k * 1000) / 1000);
    },
  };
  return unit ? <InputWithUnit {...field} unit={unit} /> : <Input {...field} />;
}

/** Text that is kept while typing. */
export function Words({ value, onChange, ...p }: { value: string | undefined; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return <Input {...p} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

export function Panel({ title, text, children, className, aside }: { title: string; text?: React.ReactNode; children: React.ReactNode; className?: string; aside?: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 sm:p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">{title}</h2>
          {text && <p className="mt-0.5 max-w-prose text-[13px] text-muted-foreground">{text}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const STATUS: Record<CheckStatus, { label: string; icon: typeof CheckCircle2; ink: string }> = {
  fail: { label: "Against the rule", icon: XCircle, ink: "text-danger" },
  ask: { label: "To be entered", icon: CircleHelp, ink: "text-info" },
  look: { label: "Look at it", icon: AlertTriangle, ink: "text-warning" },
  ok: { label: "Fine", icon: CheckCircle2, ink: "text-success" },
};

export const openChecks = (f: Facts) => f.checks.filter((c) => c.status !== "ok" && !c.settled);
export const count = (l: Check[], s: CheckStatus) => l.filter((c) => c.status === s).length;
export const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** How much of a limit is used. */
export function Meter({ label, have, limit, share, note }: { label: string; have: string; limit: string; share: number | null; note?: string }) {
  const over = share !== null && share > 1.0005;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="truncate text-muted-foreground">{label}</span>
        <span className={cn("shrink-0 font-semibold tabular-nums", over && "text-danger")}>{have}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full rounded-full transition-[width] duration-200", over ? "bg-danger" : "bg-primary")} style={{ width: `${share === null ? 0 : Math.min(share, 1) * 100}%` }} />
      </div>
      <p className={cn("mt-1 text-xs", over ? "font-medium text-danger" : "text-muted-foreground")}>{over ? `Too much: ${limit}` : limit}{note && `, ${note}`}</p>
    </div>
  );
}
