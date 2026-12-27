"use client";
// The top of the dashboard: the client's own building under the sky of this hour.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Box, ChevronLeft, ChevronRight, Layers2, Moon, Plus, Shapes, Sun } from "lucide-react";
import { canEdit, may, useAuth } from "@/lib/auth";
import { formatINRCompact, formatRelative } from "@/lib/format";
import { STEPS, type Step } from "@/lib/stages";
import type { ProjectSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProjectModel } from "@/components/common/home-model";
import { Button } from "@/components/ui/button";

type Sky = "dawn" | "day" | "dusk" | "night";
const skyAt = (h: number): Sky => (h < 5.5 || h >= 19 ? "night" : h < 7.5 ? "dawn" : h < 16.75 ? "day" : "dusk");
const greeting = (h: number) => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");

function useNow(): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export interface Shown {
  project: ProjectSummary;
  step: Step | null;
  progress: number | null;
}

export function Scene({ list, loading, waiting }: { list: Shown[]; loading: boolean; waiting: number }) {
  const { user } = useAuth();
  const now = useNow();
  const hour = now.getHours() + now.getMinutes() / 60;
  const [other, setOther] = React.useState(false);
  const [at, setAt] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  const real = skyAt(hour);
  const dark = real === "dusk" || real === "night";
  const sky: Sky = other ? (dark ? "day" : "night") : real;
  const night = sky === "dusk" || sky === "night";
  const shown = list[Math.min(at, list.length - 1)] as Shown | undefined;
  const p = shown?.project;
  const go = (d: number) => setAt((n) => (Math.min(n, list.length - 1) + d + list.length) % list.length);
  // the sun crosses from the left to the right between six and seven, the moon after it
  const way = night && !(other && !dark) ? ((hour + 24 - 17) % 24) / 13 : (hour - 5.5) / 13.5;
  const k = Math.min(0.94, Math.max(0.1, other ? 0.7 : way));

  return (
    <section className={cn("scene relative isolate overflow-hidden rounded-3xl", night ? "text-white" : "text-[#14181c]")} data-sky={sky} aria-label="Your work at a glance">
      <div className="scene-stars absolute inset-0 -z-10" aria-hidden />
      <div className="scene-orb absolute -z-10" style={{ "--x": `${34 + k * 62}%`, "--y": `${8 + (2 * k - 1) ** 2 * 34}%` } as React.CSSProperties} aria-hidden />
      <div className="scene-veil absolute inset-0 -z-10" aria-hidden />

      <div className="grid grid-cols-1 lg:min-h-[27rem] lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div className="flex flex-col p-6 pb-2 sm:p-8 sm:pb-2 lg:pb-8">
          <p className="tabular flex items-center gap-2 text-[13px] font-medium opacity-80">
            <span className="relative flex size-2" title="Updates by itself"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#2fbf71] opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-[#2fbf71]" /></span>
            {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} · {now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
          </p>
          <h1 className="mt-4 text-balance text-3xl font-semibold leading-[1.08] tracking-tight sm:text-[2.6rem]">
            {greeting(hour)}{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-3 max-w-sm text-[15px] opacity-85">
            {waiting > 0 ? (
              <a href="#waiting" className="font-medium underline decoration-brand decoration-2 underline-offset-4">{waiting} {waiting === 1 ? "thing needs" : "things need"} you today</a>
            ) : loading ? "Looking at your work…" : list.length ? "Nothing is waiting. A good time to build something new." : "Start with a drawing, or only the size of the plot."}
          </p>
          {canEdit(user) && (
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button asChild size="lg"><Link href="/projects?new=1"><Plus /> New project</Link></Button>
              <Button asChild size="lg" variant="outline" className={cn("border-transparent backdrop-blur", night ? "bg-white/15 text-white hover:bg-white/25 hover:text-white" : "bg-white/70 text-[#14181c] hover:bg-white hover:text-[#14181c]")}>
                <Link href="/planner"><Shapes /> Plan maker</Link>
              </Button>
            </div>
          )}
          {p && (
            <div className={cn("mt-6 rounded-2xl p-4 backdrop-blur-md lg:mt-auto", night ? "bg-[#0c1222]/55 ring-1 ring-white/15" : "bg-white/75 ring-1 ring-black/5")}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1" aria-live="polite">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="tabular truncate text-xs opacity-75">
                    {[STEPS.find((s) => s.step === shown?.step)?.label, shown?.progress != null ? `${shown.progress}% built` : null, may(user, "see_cost") && p.latest_total ? formatINRCompact(p.latest_total) : null, formatRelative(p.updated_at, now.getTime())].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {list.length > 1 && (
                  <span className="flex shrink-0 gap-1">
                    <Round night={night} label="Project before" onClick={() => go(-1)}><ChevronLeft /></Round>
                    <Round night={night} label="Next project" onClick={() => go(1)}><ChevronRight /></Round>
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-semibold">
                <Link href={`/projects/${p.id}`} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">Open project <ArrowRight className="size-3.5" /></Link>
                <Link href={`/design/${p.id}`} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"><Box className="size-3.5" /> See it in 3D</Link>
              </div>
            </div>
          )}
        </div>

        <div className="relative h-72 sm:h-96 lg:h-auto">
          {p && <ProjectModel key={p.id} id={p.id} name={p.name} light={night ? "night" : "day"} turns open={open} className="absolute inset-x-2 bottom-3 top-6 sm:inset-x-6 lg:bottom-6 lg:top-10" />}
          {!p && !loading && canEdit(user) && (
            <Link href="/projects?new=1" className="group absolute inset-6 flex flex-col items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:inset-12">
              <svg viewBox="0 0 240 170" className="min-h-0 w-full max-w-md flex-1 transition duration-500 group-hover:-translate-y-1.5" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" aria-hidden>
                <path d="M120 60 232 112 120 164 8 112Z" strokeDasharray="4 4" opacity=".55" />
                <path className="stroke-brand" strokeWidth="1.6" d="M120 12 184 42 120 72 56 42ZM56 42v32l64 30 64-30V42M120 72v32M56 74v32l64 30 64-30V74M120 104v32" />
                <path opacity=".7" d="M68 54v12l16 7.500V61.500ZM96 67v12l14 6.500V73.500ZM132 73.500v12l16-7.500V66ZM160 60.500v12l14-6.500V54ZM68 86v12l16 7.500V93.500ZM132 105.500v24l16-7.500V98Z" />
              </svg>
              <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold">Your first building stands here <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
            </Link>
          )}
          <div className="absolute right-4 top-4 flex gap-1.5">
            {p && (p.floors ?? 1) > 1 && <Round night={night} label={open ? "Put the floors together" : "Lift the floors apart"} on={open} onClick={() => setOpen(!open)}><Layers2 /></Round>}
            <Round night={night} label={night ? "See it by day" : "See it at night"} onClick={() => setOther(!other)}>{night ? <Sun /> : <Moon />}</Round>
          </div>
        </div>
      </div>
    </section>
  );
}

function Round({ night, label, on, onClick, children }: { night: boolean; label: string; on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex size-9 items-center justify-center rounded-full backdrop-blur transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand [&_svg]:size-4",
        on ? "bg-brand text-brand-foreground" : night ? "bg-white/15 hover:bg-white/30" : "bg-white/70 hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}
