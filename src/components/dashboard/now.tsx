"use client";
// What is going on: buildings under construction and people who enquire.
import Link from "next/link";
import { ArrowRight, HardHat } from "lucide-react";
import { formatINRCompact } from "@/lib/format";
import { useOverview } from "@/lib/marketing/hooks";
import type { SiteRow } from "@/lib/works/types";
import { ProjectModel } from "@/components/common/home-model";
import { DayChart } from "@/components/marketing/day-chart";
import { FileImage } from "@/components/works/bits";

function Ring({ value }: { value: number }) {
  const r = 20;
  const round = 2 * Math.PI * r;
  return (
    <span className="relative flex size-14 shrink-0 items-center justify-center" role="img" aria-label={`${value}% built`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--way-4)" strokeWidth="5" strokeLinecap="round" strokeDasharray={round} strokeDashoffset={round * (1 - Math.max(0, Math.min(100, value)) / 100)} className="transition-[stroke-dashoffset] duration-1000" opacity={value > 0 ? 1 : 0} />
      </svg>
      <span className="tabular text-xs font-bold">{value}%</span>
    </span>
  );
}

const Head = ({ id, title, href, link }: { id: string; title: string; href: string; link: string }) => (
  <header className="flex flex-wrap items-center justify-between gap-2">
    <h2 id={id} className="font-display text-xl font-bold tracking-tight">{title}</h2>
    <Link href={href} className="inline-flex items-center gap-1 rounded text-[13px] font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{link} <ArrowRight className="size-3.5" /></Link>
  </header>
);

export function SitesNow({ sites }: { sites: SiteRow[] }) {
  const list = [...sites].sort((a, b) => b.late - a.late || b.progress - a.progress).slice(0, 3);
  return (
    <section aria-labelledby="sites-now" className="rounded-2xl border bg-card p-5">
      <Head id="sites-now" title="On site today" href="/sites" link="All sites" />
      {!list.length ? (
        <p className="mt-6 flex items-center gap-3 pb-2 text-sm text-muted-foreground"><HardHat className="size-5" /> When a customer says yes, start the site from its project. The progress shows here.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {list.map((s) => (
            <li key={s.project_id}>
              <Link href={`/projects/${s.project_id}/progress`} className="group flex items-center gap-3 rounded-xl border p-2.5 pr-3 transition hover:border-foreground/25 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {s.cover ? <FileImage id={s.cover} alt="" className="hidden h-16 w-20 shrink-0 min-[380px]:block rounded-lg" /> : <ProjectModel id={s.project_id} name={s.name} className="hidden h-16 w-20 shrink-0 min-[380px]:block" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{s.stage ?? "All stages finished"}</span>
                  {s.late > 0 && <span className="mt-1 inline-block rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger-soft-foreground">{s.late} late</span>}
                </span>
                <Ring value={s.progress} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LeadsNow() {
  const o = useOverview(30).data;
  if (!o) return null;
  return (
    <section aria-labelledby="leads-now" className="rounded-2xl border bg-card p-5">
      <Head id="leads-now" title="People who enquire" href="/marketing/leads" link="Open leads" />
      {o.leads === 0 ? (
        <p className="mt-6 pb-2 text-sm text-muted-foreground">No enquiry in the last 30 days. Connect your pages under Marketing, or add a lead by hand.</p>
      ) : (
        <>
          <dl className="mt-3 flex flex-wrap gap-5">
            {[["Leads", String(o.leads)], ["Orders won", String(o.won)], ...(o.open_value > 0 ? [["In talks", formatINRCompact(o.open_value)]] : [])].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-display text-2xl font-semibold tracking-tight">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4"><DayChart title="Leads day by day" total="Last 30 days" height={190} data={o.days.map((d) => ({ day: d.day, value: d.leads }))} format={(v) => `${v} ${v === 1 ? "lead" : "leads"}`} /></div>
        </>
      )}
    </section>
  );
}
