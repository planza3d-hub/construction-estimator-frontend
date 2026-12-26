"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { DIR_COLOR, DIR_WORD, DIRS, DIRS8, type Dir, type Dir8 } from "@/lib/compass";

/** A compass turned the way the drawing lies. */
export function Compass({ north, size = 72, className }: { north: number; size?: number; className?: string }) {
  return (
    <svg viewBox="-50 -50 100 100" width={size} height={size} className={className} role="img" aria-label={`North is ${Math.round(north)} degrees clockwise from the top of the drawing`}>
      <circle r="49" fill="var(--card)" stroke="var(--border)" strokeWidth="1.5" />
      <CompassFace north={north} />
    </svg>
  );
}

/** The face alone, to place inside another drawing (radius 48). */
export function CompassFace({ north, ink = "var(--foreground)" }: { north: number; ink?: string }) {
  return (
    <g style={{ transform: `rotate(${north}deg)`, transition: "transform 450ms cubic-bezier(.2,.8,.2,1)" }}>
      {Array.from({ length: 24 }, (_, i) => (
        <line key={i} y1={-46} y2={i % 6 === 0 ? -40 : -43} stroke={ink} strokeOpacity={i % 6 === 0 ? 0.7 : 0.3} strokeWidth={1.4} transform={`rotate(${i * 15})`} />
      ))}
      <polygon points="0,-24 6.5,0 -6.5,0" fill={DIR_COLOR.N} />
      <polygon points="0,24 6.5,0 -6.5,0" fill={ink} fillOpacity={0.28} />
      <circle r="2.6" fill="var(--card)" stroke={ink} strokeWidth="1" />
      {DIRS.map((d, i) => {
        const a = (i * 90 * Math.PI) / 180;
        return (
          <text
            key={d}
            x={0}
            y={0}
            fontSize={d === "N" ? 14 : 11}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="central"
            fill={d === "N" ? DIR_COLOR.N : ink}
            style={{ transform: `translate(${Math.sin(a) * 32.5}px, ${-Math.cos(a) * 32.5}px) rotate(${-north}deg)`, transition: "transform 450ms cubic-bezier(.2,.8,.2,1)" }}
          >
            {d}
          </text>
        );
      })}
    </g>
  );
}

/** "Which side is the road on?" – a compass with the house in the middle. */
export function FacingDial({ value, onChange }: { value: Dir; onChange: (d: Dir) => void }) {
  const at: Record<Dir, string> = {
    N: "left-1/2 top-0 -translate-x-1/2",
    E: "right-0 top-1/2 -translate-y-1/2",
    S: "bottom-0 left-1/2 -translate-x-1/2",
    W: "left-0 top-1/2 -translate-y-1/2",
  };
  const keys: Record<string, Dir> = { ArrowUp: "N", ArrowRight: "E", ArrowDown: "S", ArrowLeft: "W" };
  return (
    <div
      role="radiogroup"
      aria-label="Which side of the plot is the road on?"
      className="relative mx-auto h-48 w-full max-w-72"
      onKeyDown={(e) => {
        const d = keys[e.key];
        if (!d) return;
        e.preventDefault();
        onChange(d);
        e.currentTarget.querySelector<HTMLButtonElement>(`[data-dir=${d}]`)?.focus();
      }}
    >
      <svg viewBox="-60 -60 120 120" className="pointer-events-none absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2" aria-hidden>
        <circle r="50" fill="var(--muted)" />
        <circle r="50" fill="none" stroke="var(--border)" strokeWidth="1.5" />
        {/* the plot, the road and the front door, turned to the road */}
        <g style={{ transform: `rotate(${DIRS.indexOf(value) * 90 - 180}deg)`, transition: "transform 450ms cubic-bezier(.2,.8,.2,1)" }}>
          <rect x="-30" y="31" width="60" height="12" rx="2" fill="#5b6168" />
          <line x1="-26" x2="26" y1="37" y2="37" stroke="#fff" strokeWidth="1.4" strokeDasharray="6 4" />
          <rect x="-21" y="-29" width="42" height="56" rx="2" fill="#dfeccf" stroke="#8fae6b" strokeWidth="1.5" />
          <rect x="-15" y="-22" width="30" height="38" rx="1.5" fill="var(--card)" stroke="var(--foreground)" strokeWidth="2.4" />
          <rect x="-5" y="14" width="10" height="4" fill="var(--brand)" />
          <path d="M0 29 V20 M-3.5 23.5 L0 20 L3.5 23.5" fill="none" stroke="var(--foreground)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      {DIRS.map((d) => {
        const on = d === value;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            data-dir={d}
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(d)}
            className={cn(
              "absolute flex h-8 min-w-16 items-center justify-center rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-transparent bg-brand text-brand-foreground shadow-md" : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              at[d],
            )}
          >
            {DIR_WORD[d]}
          </button>
        );
      })}
    </div>
  );
}

/** Eight directions to choose from: what the bottom of the drawing looks towards. */
export function FacingButtons({ value, onChange }: { value: Dir8 | null; onChange: (d: Dir8) => void }) {
  // laid out like a compass; the middle stays empty
  const grid: (Dir8 | null)[] = ["NW", "N", "NE", "W", null, "E", "SW", "S", "SE"];
  return (
    <div role="radiogroup" aria-label="The front of the house looks towards" className="grid grid-cols-3 gap-1">
      {grid.map((d) =>
        d ? (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={d === value}
            title={DIR_WORD[d]}
            onClick={() => onChange(d)}
            className={cn(
              "h-8 rounded-md border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              d === value ? "border-transparent bg-brand text-brand-foreground" : DIRS8.indexOf(d) % 2 ? "text-muted-foreground hover:bg-accent" : "hover:bg-accent",
            )}
          >
            {d.length === 1 ? DIR_WORD[d] : d}
          </button>
        ) : (
          <span key="mid" className="flex items-center justify-center text-[10px] text-muted-foreground">
            front
          </span>
        ),
      )}
    </div>
  );
}
