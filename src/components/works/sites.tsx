"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarX2, FilePlus2, HardHat, IndianRupee, ReceiptText, Wrench } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { useSites } from "@/lib/works/hooks";
import type { SiteRow } from "@/lib/works/types";
import { num } from "@/lib/works/words";
import { PageHeader } from "@/components/common/page-header";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { ProjectModel } from "@/components/common/home-model";
import { FileImage, Load } from "./bits";

export function SitesPage() {
  const sites = useSites();
  return (
    <PageContainer>
      <PageHeader title="Sites" description="Every building under construction, and what needs you there." />
      <Load q={sites}>
        {(list) => !list.length ? (
          <Card><EmptyState icon={<HardHat />} title="No site is running yet" description="When a customer says yes, open the project, choose the tab Site and start it." action={<Button asChild><Link href="/projects">Go to projects <ArrowRight /></Link></Button>} /></Card>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((s) => <SiteCard key={s.project_id} s={s} />)}</ul>
        )}
      </Load>
    </PageContainer>
  );
}

function SiteCard({ s }: { s: SiteRow }) {
  const base = `/projects/${s.project_id}`;
  const needs = [
    s.late > 0 && { icon: CalendarX2, text: `${s.late} stage${s.late === 1 ? " is" : "s are"} late`, href: "progress" },
    s.due !== null && num(s.due) > 0 && { icon: IndianRupee, text: `${formatINR(s.due)} due from the customer`, href: "payments" },
    s.changes > 0 && { icon: FilePlus2, text: `${s.changes} change${s.changes === 1 ? " waits" : "s wait"} for the customer`, href: "changes" },
    !!s.bills && { icon: ReceiptText, text: `${s.bills} contractor bill${s.bills === 1 ? "" : "s"} to settle`, href: "contractors" },
    s.defects > 0 && { icon: Wrench, text: `${s.defects} defect${s.defects === 1 ? "" : "s"} not closed`, href: "quality" },
  ].filter((n) => !!n);
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border bg-card transition duration-300 hover:shadow-xl">
      <Link href={`${base}/progress`} className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {s.cover ? <FileImage id={s.cover} alt={`Newest photo of ${s.name}`} className="aspect-[2/1] w-full" /> : <span className="model-stage relative block aspect-[2/1]"><ProjectModel id={s.project_id} name={s.name} className="absolute inset-x-6 bottom-3 top-6" /></span>}
        <span className="block space-y-3 p-5 pb-4">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0"><span className="block truncate font-semibold group-hover:underline">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{[s.customer, s.stage ? `now: ${s.stage}` : "all stages finished"].filter(Boolean).join(" · ")}</span></span>
            <span className="tabular text-lg font-semibold">{s.progress}%</span>
          </span>
          <Progress value={s.progress} />
        </span>
      </Link>
      <ul className="mt-auto border-t py-1.5 text-[13px]">
        {needs.map((n) => (
          <li key={n.href}><Link href={`${base}/${n.href}`} className="flex items-center gap-2.5 px-5 py-1.5 transition hover:bg-accent/50"><n.icon className="size-4 text-warning-soft-foreground" /><span className="flex-1">{n.text}</span><ArrowRight className="size-3.5 text-muted-foreground" /></Link></li>
        ))}
        {!needs.length && <li className="px-5 py-1.5 text-muted-foreground">Nothing is waiting{s.last_photo && ` · last photo ${formatDate(s.last_photo)}`}</li>}
      </ul>
    </li>
  );
}
