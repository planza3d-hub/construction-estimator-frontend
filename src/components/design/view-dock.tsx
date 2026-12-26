"use client";
// The one bar of buttons under the 3D view. Everything else opens above it on
// request, so the home itself stays in sight. While walking the bar fades out
// when nobody touches it, and any movement brings it back.
import * as React from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type DockPanel = "leave" | "map" | "light" | "photo" | "more" | "floors" | "colour";

const REST = 4500;

/** Goes quiet after a few seconds without a movement; `first` until that has happened once. */
export function useQuiet(active: boolean) {
  const [quiet, setQuiet] = React.useState(false);
  const [first, setFirst] = React.useState(true);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stir = React.useCallback(() => {
    clearTimeout(timer.current);
    setQuiet(false);
    if (!active) return;
    timer.current = setTimeout(() => {
      setQuiet(true);
      setFirst(false);
    }, REST);
  }, [active]);
  React.useEffect(() => {
    if (active) timer.current = setTimeout(() => (setQuiet(true), setFirst(false)), REST);
    return () => clearTimeout(timer.current);
  }, [active]);
  const asleep = quiet && active;
  // a finger wakes the bar only after the tap has ended, or the tap would also
  // press the button that appears under it
  const onPointer = (e: React.PointerEvent) => {
    if (asleep && e.pointerType === "touch") {
      clearTimeout(timer.current);
      timer.current = setTimeout(stir, 350);
    } else stir();
  };
  return { quiet: asleep, first, onPointerMove: onPointer, onFocusCapture: stir };
}

export function Dock({
  children,
  panel,
  hint,
  resting,
  quiet,
  top,
}: {
  children: React.ReactNode;
  /** What is open above the bar. */
  panel: React.ReactNode;
  hint: string | null;
  /** What stays in sight while the bar is hidden. */
  resting: React.ReactNode;
  quiet: boolean;
  /** On a phone the bar goes to the top, because the concept panel is below. */
  top: boolean;
}) {
  return (
    <div data-dock className={cn("absolute inset-x-2 bottom-3 flex flex-col items-center gap-2", top && "max-sm:bottom-auto max-sm:top-2 max-sm:z-20 max-sm:flex-col-reverse")}>
      {panel ? (
        <div role="group" className="pointer-events-auto max-w-full animate-in rounded-2xl border bg-card/90 p-3 text-xs shadow-xl backdrop-blur-md">
          {panel}
        </div>
      ) : (
        hint && <p className={cn("rounded-full bg-card/75 px-3 py-1 text-[11px] text-muted-foreground backdrop-blur-md transition-opacity duration-500", quiet && "opacity-0", top && "max-sm:hidden")}>{hint}</p>
      )}
      <div className="relative flex max-w-full justify-center">
        <div
          role="toolbar"
          aria-label="3D view"
          className={cn("flex items-center gap-0.5 rounded-full border bg-card/85 p-1 shadow-xl backdrop-blur-md transition duration-500", quiet ? "pointer-events-none translate-y-1 opacity-0" : "pointer-events-auto")}
        >
          {children}
        </div>
        {/* a press on it brings the bar back, for fingers */}
        {resting && (
          <span aria-hidden className={cn("absolute bottom-0 cursor-pointer whitespace-nowrap rounded-full bg-card/75 px-4 py-1.5 text-xs font-medium backdrop-blur-md transition-opacity duration-500", quiet ? "pointer-events-auto opacity-100" : "opacity-0")}>
            {resting}
          </span>
        )}
      </div>
    </div>
  );
}

/** Round button; its name shows above it (also in full screen, where page tooltips cannot). */
export function DockButton({ label, icon, text, on, onClick, className }: { label: string; className?: string; icon: React.ReactNode; text?: React.ReactNode; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={cn("group relative flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition [&_svg]:size-4", text && "px-2.5", on ? "bg-primary-soft text-primary-soft-foreground" : "text-foreground hover:bg-accent", className)}
    >
      {icon}
      {text && <span className="max-w-28 truncate">{text}</span>}
      {!on && (
        <span aria-hidden className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[11px] text-background shadow-md group-hover:block group-focus-visible:block pointer-coarse:hidden!">
          {label}
        </span>
      )}
    </button>
  );
}

export function DockSwitch({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 font-medium">
      <span>
        {label}
        {note && <span className="block text-[11px] font-normal text-muted-foreground">{note}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

export function FloorChips({ list, on, title, pick }: { list: { key: string; label: string }[]; on: (i: number) => boolean; title: (label: string) => string; pick: (i: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Floors">
      {list.map((s, i) => (
        <button key={s.key} type="button" aria-pressed={on(i)} title={title(s.label)} onClick={() => pick(i)} className={cn("tabular h-7 min-w-7 rounded-full px-2 font-medium transition", on(i) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}>
          {i === 0 ? "G" : i}
        </button>
      ))}
    </div>
  );
}
