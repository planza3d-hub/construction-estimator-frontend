"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatINRCompact, formatIndian, toNumber } from "@/lib/format";
import { STEPS, type Step } from "@/lib/stages";
import type { ProjectSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProjectModel } from "@/components/common/home-model";
import { Skeleton } from "@/components/ui/skeleton";
import { CountUp } from "./count-up";

export function Figure({ label, value, format, sub, href, dark, loading, children }: { label: string; value: number | null; format: (n: number) => string; sub: string; href?: string; dark?: boolean; loading?: boolean; children?: React.ReactNode }) {
  const inner = (
    <>
      <span className="flex items-center justify-between gap-2 text-[13px] font-medium">
        <span className={dark ? "text-white/75" : "text-muted-foreground"}>{label}</span>
        {href && <ArrowUpRight className={cn("size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5", dark ? "text-white/60" : "text-muted-foreground")} />}
      </span>
      {loading ? <Skeleton className={cn("mt-3 h-9 w-28", dark && "bg-white/15")} /> : <span className="mt-2 block font-display text-[1.9rem] font-semibold leading-tight tracking-tight sm:text-4xl">{value === null ? "—" : <CountUp value={value} format={format} />}</span>}
      <span className={cn("mt-1 block text-xs", dark ? "text-white/70" : "text-muted-foreground")}>{loading ? " " : sub}</span>
      {children}
    </>
  );
  const look = cn("group relative flex min-w-0 flex-col overflow-hidden rounded-2xl p-4 sm:p-5", dark ? "bg-[#14181c] text-white ring-1 ring-white/10" : "border bg-card", href && "transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring");
  return href ? <Link href={href} className={look}>{inner}</Link> : <div className={look}>{inner}</div>;
}

/** All projects in the order of the work; each column shows the building touched last. */
export function Pipeline({ groups, cost }: { groups: Record<Step, ProjectSummary[]>; cost: boolean }) {
  const all = STEPS.reduce((n, s) => n + groups[s.step].length, 0);
  return (
    <section aria-labelledby="way" className="overflow-hidden rounded-2xl border bg-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
        <h2 id="way" className="text-lg font-semibold tracking-tight">From drawing to keys</h2>
        <p className="text-[13px] text-muted-foreground">Where your {formatIndian(all)} {all === 1 ? "project stands" : "projects stand"}</p>
      </header>
      <div className="mx-5 mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        {STEPS.map((s, i) => groups[s.step].length > 0 && <span key={s.step} className="grow-in origin-left first:rounded-l-full last:rounded-r-full" style={{ flexGrow: groups[s.step].length, background: `var(--way-${i + 1})`, animationDelay: `${i * 90}ms` }} />)}
      </div>
      <ol className="relative mt-3 flex snap-x gap-0 overflow-x-auto px-2 pb-3 [scrollbar-width:thin]">
        {STEPS.map((s, i) => {
          const list = groups[s.step];
          const sum = list.reduce((n, p) => n + (toNumber(p.latest_total) ?? 0), 0);
          return (
            <li key={s.step} className="min-w-[10.5rem] flex-1 snap-start xl:min-w-0">
              <Link href={s.step === "site" ? "/sites" : `/projects?step=${s.step}`} className="group flex h-full flex-col rounded-xl px-3 py-3 xl:px-2 2xl:px-3 transition hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium"><span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--way-${i + 1})` }} aria-hidden />{s.label}</span>
                <span className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-semibold tracking-tight"><CountUp value={list.length} format={(n) => formatIndian(Math.round(n))} /></span>
                  {cost && sum > 0 && <span className="text-[13px] text-muted-foreground">{formatINRCompact(sum)}</span>}
                </span>
                {list[0] ? <ProjectModel id={list[0].id} name={list[0].name} className="mt-2 h-28 w-full" /> : <span className="mt-2 flex h-28 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">None yet</span>}
                <span className="mt-2 truncate text-xs text-muted-foreground">{list[0]?.name ?? s.text}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
