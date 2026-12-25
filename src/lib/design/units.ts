// Display unit for drawn lengths (dimensions, object sizes). Metres or
// feet-inches; remembered per browser.
import * as React from "react";

export type LengthUnit = "m" | "ft";

const KEY = "design.lengthUnit";
let current: LengthUnit = "m";
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  const saved = window.localStorage.getItem(KEY);
  if (saved === "m" || saved === "ft") current = saved;
}

export function getLengthUnit(): LengthUnit {
  return current;
}

export function setLengthUnit(u: LengthUnit): void {
  current = u;
  if (typeof window !== "undefined") window.localStorage.setItem(KEY, u);
  listeners.forEach((l) => l());
}

export function useLengthUnit(): [LengthUnit, (u: LengthUnit) => void] {
  const u = React.useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => "m" as LengthUnit,
  );
  return [u, setLengthUnit];
}

/** 3.658 → `12'-0"` */
export function feetInches(m: number): string {
  const totalIn = Math.round((m / 0.0254) * 2) / 2; // nearest half inch
  const ft = Math.floor(totalIn / 12);
  const inch = totalIn - ft * 12;
  const inStr = Number.isInteger(inch) ? `${inch}` : inch.toFixed(1);
  return `${ft}'-${inStr}"`;
}

export function formatLength(m: number, unit: LengthUnit = current): string {
  return unit === "ft" ? feetInches(m) : `${m.toFixed(m < 10 ? 2 : 1)} m`;
}
