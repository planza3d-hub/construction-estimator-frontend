"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarX2, FilePlus2, HardHat, IndianRupee, ReceiptText, Wrench } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { may, useAuth } from "@/lib/auth";
import { useSites } from "@/lib/works/hooks";
import type { SiteRow } from "@/lib/works/types";
import { num } from "@/lib/works/words";
import { PageHeader } from "@/components/common/page-header";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import Image from "next/image";
import { ProjectModel } from "@/components/common/home-model";
import { FileImage, Load } from "./bits";

export function SitesPage() {
  const sites = useSites();
  return (
    <PageContainer>
      <PageHeader title="Sites" description="Track construction progress and outstanding work." />
      <Load q={sites}>
        {(list) => !list.length ? (
          <Card className="overflow-hidden"><EmptyState picture={<Image src="/brand/stages/04-on-site.png" fill alt="" className="object-contain p-5" sizes="420px" />} icon={<HardHat />} title="No site is running yet" description="Once a project is approved, open its Site tab to start tracking construction." action={<Button asChild><Link href="/projects">Go to projects <ArrowRight /></Link></Button>} /></Card>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((s) => <SiteCard key={s.project_id} s={s} />)}</ul>
        )}
      </Load>
    </PageContainer>
  );
}

function SiteCard({ s }: { s: SiteRow }) {
  const costs = may(useAuth().user, "see_cost");
  const base = `/projects/${s.project_id}`;
  const needs = [
    s.late > 0 && { icon: CalendarX2, text: `${s.late} stage${s.late === 1 ? " is" : "s are"} late`, href: "progress" },
    costs && s.due !== null && num(s.due) > 0 && { icon: IndianRupee, text: `${formatINR(s.due)} due from the customer`, href: "payments" },
    s.changes > 0 && { icon: FilePlus2, text: `${s.changes} change${s.changes === 1 ? " waits" : "s wait"} for the customer`, href: "changes" },
    costs && !!s.bills && { icon: ReceiptText, text: `${s.bills} contractor bill${s.bills === 1 ? "" : "s"} to settle`, href: "contractors" },
    s.defects > 0 && { icon: Wrench, text: `${s.defects} defect${s.defects === 1 ? "" : "s"} not closed`, href: "quality" },
  ].filter((n) => !!n);
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border bg-card transition duration-150 hover:border-foreground/40 hover:shadow-sm">
      <Link href={`${base}/progress`} className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {s.cover ? <FileImage id={s.cover} alt={`Newest photo of ${s.name}`} className="aspect-[2/1] w-full" /> : <span className="model-stage relative block aspect-[2/1]"><ProjectModel id={s.project_id} name={s.name} className="absolute inset-x-6 bottom-3 top-6" /></span>}
        <span className="block space-y-3 p-5 pb-4">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0"><span className="block truncate font-display text-lg font-bold tracking-tight group-hover:underline">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{[s.customer, s.stage ? `now: ${s.stage}` : "all stages finished"].filter(Boolean).join(" · ")}</span></span>
            <span className="tabular font-display text-xl font-bold">{s.progress}%</span>
          </span>
          <Progress value={s.progress} />
        </span>
      </Link>
      <ul className="mt-auto border-t py-1.5 text-[13px]">
        {needs.map((n) => (
          <li key={n.href}><Link href={`${base}/${n.href}`} className="flex items-center gap-2.5 px-5 py-2.5 transition hover:bg-accent/50"><n.icon className="size-4 text-warning-soft-foreground" /><span className="flex-1">{n.text}</span><ArrowRight className="size-3.5 text-muted-foreground" /></Link></li>
        ))}
        {!needs.length && <li className="px-5 py-1.5 text-muted-foreground">Nothing is waiting{s.last_photo && ` · last photo ${formatDate(s.last_photo)}`}</li>}
      </ul>
    </li>
  );
}
