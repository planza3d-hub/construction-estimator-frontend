"use client";
import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, CalendarCheck, Clock, FileUp, IndianRupee, Lightbulb, MessageCircle, Plug, Sparkles, Target, Trophy, UserPlus, Users,
} from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDateTime, formatINRCompact, formatIndian } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useOverview } from "@/lib/marketing/hooks";
import { STAGES, money } from "@/lib/marketing/words";
import type { Overview } from "@/lib/marketing/types";
import { cn } from "@/lib/utils";
import { StatCard } from "@/components/common/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { SourceName } from "./bits";
import { DayChart } from "./day-chart";
import { AddLeadDialog } from "./add-lead";

type Days = "7" | "30" | "90";
export const PERIODS: { value: Days; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

function Change({ now, before, lessIsGood }: { now: number | null; before: number | null; lessIsGood?: boolean }) {
  if (now === null || !before) return <>No earlier figure to compare</>;
  const p = Math.round(((now - before) / before) * 100);
  if (p === 0) return <>Same as the period before</>;
  const good = p > 0 !== !!lessIsGood;
  return (
    <>
      <span className={cn("font-medium", lessIsGood === undefined ? "" : good ? "text-success-soft-foreground" : "text-danger-soft-foreground")}>
        {p > 0 ? "▲" : "▼"} {Math.abs(p)}%
      </span>{" "}
      than the period before
    </>
  );
}

export function OverviewPage() {
  const { user } = useAuth();
  const [days, setDays] = React.useState<Days>("30");
  const o = useOverview(Number(days));
  const v = o.data;
  if (o.isError) return <Card><ErrorState error={o.error} onRetry={() => o.refetch()} /></Card>;
  if (v?.now.empty) return <Start edit={may(user, "marketing")} connected={v.now.connected.length > 0} />;
  const cost = v && v.spend > 0 && v.ad_leads > 0 ? v.spend / v.ad_leads : null;
  const costBefore = v && v.spend_before > 0 && v.ad_leads_before > 0 ? v.spend_before / v.ad_leads_before : null;
  const cur = v?.now.currency;

  return (
    <div className="space-y-5">
      <Segmented aria-label="Period" value={days} onChange={setDays} options={PERIODS} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Spent on ads" icon={<IndianRupee />} loading={!v} value={v && money(v.spend, cur)} sub={v && <Change now={v.spend} before={v.spend_before} />} />
        <StatCard label="Leads" icon={<Users />} loading={!v} value={v && formatIndian(v.leads)} sub={v && <Change now={v.leads} before={v.leads_before} lessIsGood={false} />} />
        <StatCard label="Cost of one ad lead" icon={<Target />} loading={!v} value={cost === null ? "—" : money(cost, cur)} sub={v && <Change now={cost} before={costBefore} lessIsGood />} />
        <StatCard
          label="Orders won"
          icon={<Trophy />}
          loading={!v}
          value={v && <>{formatIndian(v.won)}{v.won_value > 0 && <span className="text-lg font-medium text-muted-foreground"> · {formatINRCompact(v.won_value)}</span>}</>}
          sub={v && (v.leads ? `${((v.won / v.leads) * 100).toFixed(1)}% of the leads` : "No leads in this period")}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Day by day</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            {v ? (
              <>
                <DayChart title="Leads" total={`${v.leads} in ${days} days`} data={v.days.map((d) => ({ day: d.day, value: d.leads }))} format={(n) => `${n} lead${n === 1 ? "" : "s"}`} />
                <DayChart title="Spent on ads" total={money(v.spend, cur)} data={v.days.map((d) => ({ day: d.day, value: d.spend }))} format={(n) => money(n, cur)} height={120} />
              </>
            ) : (
              <Skeleton className="h-72" />
            )}
          </CardContent>
        </Card>
        <div className="space-y-5">
          <Attention v={v} />
          <Visits v={v} />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Where good leads come from</CardTitle>
            <CardDescription>A lead is good once they are interested, visit, get a quotation or order.</CardDescription>
          </CardHeader>
          {v ? <Sources v={v} /> : <Skeleton className="m-5 h-40" />}
        </Card>
        <Funnel v={v} />
      </div>
      {v?.writer && may(user, "marketing") && <AdviceCard days={Number(days)} />}
    </div>
  );
}

function Start({ edit, connected }: { edit: boolean; connected: boolean }) {
  const [add, setAdd] = React.useState(false);
  const example = useAct(() => marketing.loadExample(), { done: "Example loaded" });
  const steps = [
    { icon: Plug, title: "Connect your ad accounts", text: "Facebook, Instagram, YouTube and Google. Leads and costs then come in by themselves.", href: "/marketing/setup" },
    { icon: FileUp, title: "Bring the leads you have", text: "Upload an Excel or CSV list. People who are in it twice become one lead.", href: "/marketing/leads?import=1" },
    { icon: MessageCircle, title: "Choose your messages", text: "Ready texts for WhatsApp, ads, posts, videos, email and calls, in English and Hindi.", href: "/marketing/templates" },
  ];
  return (
    <div className="space-y-5">
      <Card className="p-6 sm:p-8">
        <h2 className="text-xl font-semibold tracking-tight">{connected ? "Connected. Your first leads will appear here." : "Every enquiry in one place, answered quickly"}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {connected
            ? "New leads are fetched every few minutes, and the figures of your ads about once an hour."
            : "See which ads bring customers, call new leads with an AI assistant, follow up on WhatsApp and never forget anyone."}
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <Link key={s.title} href={s.href} className="group rounded-xl border p-5 transition hover:border-ring/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground"><s.icon className="size-4" /></span>
                <span className="text-xs text-muted-foreground">Step {i + 1}</span>
              </div>
              <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold">{s.title} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></p>
              <p className="mt-1 text-[13px] text-muted-foreground">{s.text}</p>
            </Link>
          ))}
        </div>
        {edit && (
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t pt-5">
            <Button onClick={() => setAdd(true)}><UserPlus /> Add a lead by hand</Button>
            {!connected && (
              <Button variant="outline" loading={example.isPending} onClick={() => example.mutate(undefined)}>
                <Sparkles /> Look around with example data
              </Button>
            )}
          </div>
        )}
      </Card>
      <AddLeadDialog open={add} onOpenChange={setAdd} />
    </div>
  );
}

const NAMES = { meta: "Facebook and Instagram", google: "Google and YouTube", whatsapp: "WhatsApp", sarvam: "the calling assistant", pictures: "AI photos and clips", voice: "the voice for videos", youtube: "the YouTube channel" };

function Attention({ v }: { v?: Overview }) {
  const n = v?.now;
  const items: { icon: React.ReactNode; text: string; href: string; bad?: boolean }[] = [];
  if (n) {
    for (const b of n.broken) items.push({ icon: <Plug />, text: `${NAMES[b.provider][0].toUpperCase()}${NAMES[b.provider].slice(1)} must be connected again`, href: "/marketing/setup", bad: true });
    if (n.waiting) items.push({ icon: <Clock />, text: `${n.waiting} new lead${n.waiting === 1 ? " is" : "s are"} waiting for a first call`, href: "/marketing/leads?show=waiting", bad: true });
    if (n.unread) items.push({ icon: <MessageCircle />, text: `${n.unread} WhatsApp chat${n.unread === 1 ? "" : "s"} to answer`, href: "/marketing/whatsapp" });
    if (n.overdue) items.push({ icon: <CalendarCheck />, text: `${n.overdue} follow-up${n.overdue === 1 ? " is" : "s are"} overdue`, href: "/marketing/leads?show=overdue" });
    for (const c of n.costly)
      items.push({ icon: <IndianRupee />, text: `"${c.name}" costs much more per lead than your other ads: ${money(c.spend, n.currency)} for ${c.leads} lead${c.leads === 1 ? "" : "s"} in 14 days`, href: "/marketing/ads" });
    if (n.refused) items.push({ icon: <AlertTriangle />, text: `WhatsApp refused ${n.refused} template${n.refused === 1 ? "" : "s"}`, href: "/marketing/templates" });
  }
  return (
    <Card>
      <CardHeader><CardTitle>Needs you now</CardTitle></CardHeader>
      <CardContent className="px-2 pb-2">
        {!n ? (
          <Skeleton className="mx-3 mb-3 h-24" />
        ) : items.length === 0 ? (
          <p className="px-3 pb-3 text-[13px] text-muted-foreground">Nothing is waiting. Well done.</p>
        ) : (
          items.map((i) => (
            <Link key={i.text} href={i.href} className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className={cn("mt-0.5 [&_svg]:size-4", i.bad ? "text-danger" : "text-muted-foreground")}>{i.icon}</span>
              <span className="min-w-0 flex-1 break-words">{i.text}</span>
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function Visits({ v }: { v?: Overview }) {
  if (!v?.now.visits.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle>Site visits this week</CardTitle></CardHeader>
      <CardContent className="px-2 pb-2">
        {v.now.visits.map((x) => (
          <Link key={x.id} href={`/marketing/leads?lead=${x.id}`} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0 truncate font-medium">{x.name}</span>
            <span className="shrink-0 text-muted-foreground">{formatDateTime(x.at)}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function Sources({ v }: { v: Overview }) {
  const max = Math.max(1, ...v.sources.map((s) => s.leads));
  if (!v.sources.length) return <p className="px-5 pb-6 text-[13px] text-muted-foreground">No leads and no ads in this period.</p>;
  return (
    <TableContainer>
      <Table>
        <THead>
          <tr><TH>Source</TH><TH className="w-1/3">Leads</TH><TH numeric>Good</TH><TH numeric>Won</TH><TH numeric>Spent</TH><TH numeric>Cost per lead</TH></tr>
        </THead>
        <TBody>
          {v.sources.map((s) => (
            <TR key={s.source}>
              <TD><SourceName source={s.source} /></TD>
              <TD>
                <div className="flex items-center gap-2" title={`${s.leads} leads, ${s.good} of them good`}>
                  <div className="relative h-2.5 min-w-16 flex-1">
                    <div className="absolute inset-y-0 left-0 rounded-r bg-[var(--series-1)] opacity-35" style={{ width: `${(s.leads / max) * 100}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-r bg-[var(--series-1)]" style={{ width: `${(s.good / max) * 100}%` }} />
                  </div>
                  <span className="tabular w-7 text-right">{s.leads}</span>
                </div>
              </TD>
              <TD numeric>{s.leads ? <>{s.good} <span className="text-xs text-muted-foreground">({Math.round((s.good / s.leads) * 100)}%)</span></> : "—"}</TD>
              <TD numeric>{s.won || "—"}</TD>
              <TD numeric>{s.spend ? money(s.spend, v.now.currency) : "—"}</TD>
              <TD numeric>{s.spend && s.leads ? money(s.spend / s.leads, v.now.currency) : "—"}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
      <p className="flex flex-wrap gap-4 px-4 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-r bg-[var(--series-1)]" /> Good leads</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-r bg-[var(--series-1)] opacity-35" /> All leads</span>
      </p>
    </TableContainer>
  );
}

function Funnel({ v }: { v?: Overview }) {
  const rows = STAGES.map((s) => ({ ...s, n: v?.stages[s.id] ?? 0 }));
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Where these leads are now</CardTitle>
        {v && (
          <CardDescription>
            {v.answer_minutes !== null && <>First contact after {v.answer_minutes < 120 ? `${v.answer_minutes} min` : `${Math.round(v.answer_minutes / 60)} hours`} (middle value). </>}
            {v.calls > 0 && <>The assistant reached {v.talks} of {v.calls} calls.</>}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-1">
        {rows.map((r) => (
          <Link key={r.id} href={`/marketing/leads?stage=${r.id}`} title={r.hint} className="grid grid-cols-[84px_1fr_28px] items-center gap-3 rounded-md py-1.5 text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="text-muted-foreground">{r.label}</span>
            <span className="h-3 rounded-r" style={{ width: `${(r.n / max) * 100}%`, minWidth: r.n ? 4 : 0, background: r.id === "lost" ? "var(--chart-axis)" : "var(--series-1)" }} />
            <span className="tabular text-right">{r.n}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function AdviceCard({ days }: { days: number }) {
  const ask = useAct(() => marketing.advice(days));
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>What should we do next?</CardTitle>
          <CardDescription>Claude reads the figures above, without names or numbers of customers, and suggests the next steps.</CardDescription>
        </div>
        <Button variant="outline" size="sm" loading={ask.isPending} onClick={() => ask.mutate(undefined)}>
          {!ask.isPending && <Lightbulb />} {ask.data ? "Ask again" : "Ask Claude"}
        </Button>
      </CardHeader>
      {ask.data && (
        <CardContent className="space-y-4" aria-live="polite">
          <p className="max-w-3xl text-sm">{ask.data.summary}</p>
          <ol className="grid gap-3 md:grid-cols-2">
            {ask.data.steps.map((s, i) => (
              <li key={i} className="flex gap-3 rounded-xl border p-4">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground">{i + 1}</span>
                <div><p className="text-sm font-medium">{s.title}</p><p className="mt-0.5 text-[13px] text-muted-foreground">{s.why}</p></div>
              </li>
            ))}
          </ol>
        </CardContent>
      )}
    </Card>
  );
}
