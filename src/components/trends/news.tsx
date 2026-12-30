"use client";
// The measurements themselves, and the articles they come from.
import * as React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReadNow } from "@/hooks/trends";
import { canEdit, useAuth } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { rising } from "@/lib/trends/heat";
import type { Article, Heat, Pulse, TopicKind } from "@/lib/trends/types";
import { Change, Section, Spark } from "./bits";

const DOT: Record<string, string> = { sage: "#94a088", olive: "#6f7650", emerald: "#2f5a41", aqua: "#85c3c8", blue: "#2c4463", burgundy: "#642733", terracotta: "#b4623f", chocolate: "#5b3f30", butter: "#ecd27c", blush: "#dba89f", cream: "#efe6d8", black: "#2b2c2e" };

/** What rises fastest, moving past; it stands still for whoever prefers that or points at it. */
export function Ticker({ pulse, pick }: { pulse?: Pulse; pick: (t: { id: string; name: string }) => void }) {
  const list = rising(pulse, ["colour", "material", "style", "element"], 10);
  if (list.length < 4) return null;
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center gap-8 pr-8">
      {list.map((t) => (
        <li key={t.id}>
          <button type="button" tabIndex={hidden ? -1 : undefined} onClick={() => pick({ id: t.id, name: t.name })} className="flex items-center gap-2.5 whitespace-nowrap rounded-md py-2 text-sm font-medium transition hover:opacity-70 focus-visible:outline-2 focus-visible:outline-ring">
            {DOT[t.id] && <span className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: DOT[t.id] }} />}
            {t.name} <Change value={t.change} /> <Spark line={t.line} className="h-4 w-12 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div role="region" aria-label="Rising now" className="trend-ticker flex items-center overflow-hidden rounded-full border bg-card pl-5">
      <span className="z-10 shrink-0 bg-card pr-5 text-sm font-semibold">Rising</span>
      <div className="flex min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_2rem,#000_calc(100%-3rem),transparent)]"><div className="trend-ticker-row flex">{row(false)}{row(true)}</div></div>
    </div>
  );
}

function Table({ name, list, pick }: { name: string; list: Heat[]; pick: (t: { id: string; name: string }) => void }) {
  const top = Math.max(...list.map((t) => t.share), 0.1);
  return (
    <div>
      <h3 className="mb-2 flex items-baseline justify-between font-semibold">{name}<span className="text-xs font-normal text-muted-foreground">articles in 100, change</span></h3>
      <ul>
        {list.slice(0, 8).map((t, i) => (
          <li key={t.id}>
            <button type="button" onClick={() => pick({ id: t.id, name: t.name })} title={`${t.articles} articles in ${t.publications} magazines`} className="group relative grid h-10 w-full grid-cols-[1fr_auto_3.5rem] items-center gap-3 overflow-hidden rounded-md px-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring">
              <motion.span aria-hidden className="absolute inset-y-1 left-0 rounded-md bg-primary-soft transition-colors group-hover:bg-brand/60" initial={{ width: 0 }} whileInView={{ width: `${(t.share / top) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.04, ease: "easeOut" }} />
              <span className="relative flex min-w-0 items-center gap-2 font-medium">{DOT[t.id] && <span className="size-3 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: DOT[t.id] }} />}<span className="truncate">{t.name}</span></span>
              <span className="relative tabular-nums">{t.share.toFixed(1)}</span>
              <Change value={t.change} className="relative text-right text-[13px]" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function News({ pulse, failed, pending, pick }: { pulse?: Pulse; failed: boolean; pending: boolean; pick: (t: { id: string; name: string }) => void }) {
  const readNow = useReadNow();
  const editor = canEdit(useAuth().user);
  const of = (k: TopicKind) => (pulse?.topics ?? []).filter((t) => t.kind === k && t.articles > 0);
  const latest = React.useMemo(() => {
    const m = new Map<string, Article>();
    // articles about at least two topics say more about design
    for (const t of pulse?.topics ?? []) for (const a of t.latest) if (a.topics.length > 2) m.set(a.link, a);
    const seen = new Map<string, number>();
    return [...m.values()].sort((a, b) => Date.parse(b.published) - Date.parse(a.published)).filter((a) => { const n = (seen.get(a.source) ?? 0) + 1; seen.set(a.source, n); return n < 3; }).slice(0, 10);
  }, [pulse]);
  return (
    <Section
      id="news"
      title="What the magazines say"
      text={pulse?.articles ? `Counted in ${pulse.articles} articles of the last ${pulse.days} days.` : undefined}
      aside={editor && <Button variant="outline" loading={readNow.isPending || !!pulse?.reading} onClick={() => readNow.mutate()}>{!readNow.isPending && !pulse?.reading && <RefreshCw />} {pulse?.reading ? "Reading…" : "Read now"}</Button>}
    >
      {pending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : failed ? (
        <p role="alert" className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">The measurements can&apos;t be reached right now. The photos and designs above still work.</p>
      ) : !pulse?.articles ? (
        <p role="status" className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">The magazines are being read for the first time. Figures appear here in a minute or two.</p>
      ) : (
        <>
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-3">
            <Table name="Colours" list={of("colour")} pick={pick} />
            <Table name="Materials" list={of("material")} pick={pick} />
            <Table name="Styles and details" list={[...of("style"), ...of("element")].sort((a, b) => b.share - a.share)} pick={pick} />
          </div>
          <ul className="grid gap-x-8 border-t sm:grid-cols-2">
            {latest.map((a) => (
              <li key={a.link} className="border-b">
                <a href={a.link} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-4 py-3.5 focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="min-w-0"><span className="line-clamp-2 text-[15px] font-medium leading-snug group-hover:underline group-hover:underline-offset-2">{a.title}</span><span className="mt-1 block text-xs text-muted-foreground">{a.source}, {formatRelative(a.published)}</span></span>
                  <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              </li>
            ))}
          </ul>
          <details className="text-sm text-muted-foreground">
            <summary className="w-fit cursor-pointer font-medium text-foreground">How this is measured</summary>
            <p className="mt-2 max-w-3xl">Every six hours the public news feeds of {pulse.sources.length} design magazines are read. We count how many articles mention a colour, material, style or country. The change compares each magazine with its own {pulse.days} days before. Only headlines and links are kept. Photos are shown from the sites they belong to, each with its source, and only from sites whose rules allow it; they are sorted by what they show. The articles and photos belong to their magazines and photographers. Designs marked “Ready to build in 3D” are our own.</p>
            <p className="mt-2">{pulse.sources.map((s, i) => <React.Fragment key={s.name}>{i > 0 && ", "}<a href={s.site} target="_blank" rel="noreferrer" className={cn("underline underline-offset-2", !s.ok && "opacity-60")} title={s.ok ? undefined : "Could not be read the last time"}>{s.name}</a></React.Fragment>)}.</p>
          </details>
        </>
      )}
    </Section>
  );
}
