"use client";
import * as React from "react";
import { Ban, Pipette } from "lucide-react";
import { cn } from "@/lib/utils";

const INKS = ["#14181c", "#59626b", "#9aa3ab", "#ffffff", "#7a1f2b", "#c0392b", "#b5532b", "#e67e22", "#e0a800", "#1f6b4a", "#2e9e6b", "#127a86", "#1f5fbf", "#23366f", "#6b3fa0", "#b03a78"];
const LIGHT = ["#fff59d", "#ffe0b2", "#ffccbc", "#f8bbd0", "#d1c4e9", "#bbdefb", "#b2ebf2", "#c8e6c9", "#f1f1ee", "#dfe3e7"];

/** Swatches and a free choice. `clear` offers no colour. */
export function Swatches({ value, onChange, light, clear, label }: { value?: string | null; onChange: (c: string | null) => void; light?: boolean; clear?: string; label: string }) {
  return (
    <div className="w-52 space-y-2" role="group" aria-label={label}>
      <div className="grid grid-cols-8 gap-1.5">
        {[...(light ? LIGHT : INKS)].map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(c)} className={cn("size-5 rounded-md border border-black/15 transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", value === c && "ring-2 ring-foreground ring-offset-1 ring-offset-popover")} style={{ background: c }} />)}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <label className="flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-accent"><Pipette className="size-3.5" /> Own colour<input type="color" className="sr-only" value={/^#[0-9a-f]{6}$/i.test(value ?? "") ? value! : "#1f5fbf"} onChange={(e) => onChange(e.target.value)} /></label>
        {clear && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(null)} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-accent"><Ban className="size-3.5" /> {clear}</button>}
      </div>
    </div>
  );
}
export const ColourPick = ({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) => <Swatches label={label} value={value} onChange={(c) => c && onChange(c)} />;
