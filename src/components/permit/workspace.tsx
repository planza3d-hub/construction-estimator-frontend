"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, CircleAlert, ClipboardCheck, FileStack, Files, FileText, Landmark, Loader2, Map as MapIcon, PencilRuler } from "lucide-react";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { usePermit, usePermitDraft } from "@/hooks/permit";
import { usePlans, useProject } from "@/hooks/queries";
import { useCompany } from "@/lib/documents/hooks";
import { formatDate } from "@/lib/format";
import { papersOf } from "@/lib/permit/papers";
import type { Meta } from "@/lib/permit/sheets";
import { num, type PermitPage } from "@/lib/permit/types";
import { cn } from "@/lib/utils";
import { today } from "@/lib/works/words";
import { many, openChecks } from "./bits";
import { Checks } from "./checks";
import { Details } from "./details";
import { Drawings } from "./drawings";
import { Papers } from "./papers";
import { Site } from "./site";
import { Track } from "./track";

const VIEWS = [
  { id: "site", label: "Site plan", icon: MapIcon },
  { id: "checks", label: "Checks", icon: ClipboardCheck },
  { id: "drawings", label: "Drawings", icon: FileStack },
  { id: "details", label: "Details", icon: FileText },
  { id: "papers", label: "Papers and forms", icon: Files },
  { id: "office", label: "At the office", icon: Landmark },
] as const;
type View = (typeof VIEWS)[number]["id"];

export function PermitWorkspace({ id }: { id: string }) {
  const page = usePermit(id);
  const plans = usePlans(id);
  if (page.isPending || plans.isPending) return <PageContainer><Skeleton className="h-52 rounded-xl" /><Skeleton className="h-[60dvh] rounded-xl" /></PageContainer>;
  if (page.isError) return <PageContainer><ErrorState error={page.error} onRetry={() => page.refetch()} /></PageContainer>;
  const drawn = (plans.data ?? []).some((p) => p.walls.length > 0);
  return drawn && page.data.facts ? <Made id={id} page={page.data} /> : <Start id={id} problem={drawn ? page.data.problem : null} />;
}

// ---------------------------------------------------------------- without plans

const DOES = [
  ["Site plan", "Your plot with setbacks, roads, tanks and parking. Drag the house and see at once whether it fits."],
  ["Checks", "Coverage, floor area, height, rooms, windows and stairs against the rules, each with its source."],
  ["Drawings", "Site plan, floor plans, elevations, sections and area statement on real sheet sizes, as PDF and CAD."],
  ["At the office", "Documents, filled-in forms, questions of the office and the permit with its last day, in one place."],
];

function Start({ id, problem }: { id: string; problem: string | null }) {
  return (
    <PageContainer>
      <section className="side-menu overflow-hidden rounded-xl">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:p-14">
          <div className="flex flex-col items-start justify-center">
            <h1 className="font-display text-balance text-3xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">From your plan to the building permit</h1>
            <p className="mt-4 max-w-lg text-pretty text-[15px] leading-relaxed text-white/75">The app draws the sheets the office wants, checks them against the rules and keeps the application in order. Your architect checks, signs and hands them in.</p>
            <Button asChild size="lg" className="mt-7"><Link href={`/projects/${id}/plans`}><PencilRuler /> {problem ? "Open the plans" : "Draw the plans first"}</Link></Button>
            {problem && <Callout tone="danger" className="mt-5 max-w-lg" title="These plans cannot be measured yet">{problem}</Callout>}
          </div>
          <Stamped />
        </div>
      </section>
      <ol className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">{DOES.map(([t, w]) => <li key={t} className="bg-card p-5"><h2 className="font-semibold">{t}</h2><p className="mt-1 text-[13px] text-muted-foreground">{w}</p></li>)}</ol>
    </PageContainer>
  );
}

/** A site plan with the stamp of the office. */
function Stamped() {
  return (
    <svg viewBox="0 0 440 340" className="mx-auto w-full max-w-lg" aria-hidden>
      <rect x="0" y="286" width="440" height="40" fill="#ffffff" fillOpacity="0.08" />
      <path d="M0 306H440" stroke="#ffffff" strokeOpacity="0.45" strokeDasharray="14 10" strokeWidth="1.5" />
      <rect x="96" y="20" width="230" height="266" fill="none" stroke="#fff" strokeWidth="3" />
      <rect x="122" y="50" width="178" height="198" fill="none" stroke="#fff" strokeOpacity="0.6" strokeDasharray="2 6" strokeWidth="1.6" />
      <path d="M134 60H288V206H236V238H134Z" fill="#f7ce51" fillOpacity="0.2" stroke="#f7ce51" strokeWidth="2.6" />
      <path d="M134 128H214M214 60V168M214 168H288M176 128V238" stroke="#f7ce51" strokeWidth="1.6" fill="none" />
      <path d="M96 4H326M96 0V8M326 0V8M350 20V286M346 20H354M346 286H354" stroke="#86bbf5" strokeWidth="1.4" />
      <g transform="translate(330 214) rotate(-14)"><circle r="58" fill="#12304a" /><circle r="58" fill="none" stroke="#7fd6a4" strokeWidth="4" /><circle r="47" fill="none" stroke="#7fd6a4" strokeWidth="1.5" /><path d="M-20 1L-6 16L22 -15" fill="none" stroke="#7fd6a4" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></g>
    </svg>
  );
}

// ---------------------------------------------------------------- the application

function Made({ id, page }: { id: string; page: PermitPage }) {
  const project = useProject(id).data;
  const company = useCompany().data?.name;
  const draft = usePermitDraft(id, page.setup);
  const s = draft.setup;
  const f = React.useMemo(() => {
    const m = draft.live ?? page.facts!;
    // marks follow the pointer at once; the measuring comes after
    return draft.dirty && s.marks.length ? { ...m, marks: s.marks, marks_drawn: false } : m;
  }, [draft.live, draft.dirty, page.facts, s.marks]);
  const asked = useSearchParams().get("view");
  const [view, setView] = React.useState<View>(VIEWS.some((v) => v.id === asked) ? (asked as View) : "site");
  const show = (v: View) => {
    setView(v);
    const url = new URL(window.location.href);
    if (v === "site") url.searchParams.delete("view");
    else url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
  };
  const st = page.state;
  const open = openChecks(f);
  const against = open.filter((c) => c.status === "fail").length;
  const list = papersOf(f, s).filter((p) => p.need === "always");
  const state = (k: string) => page.papers.find((x) => x.paper === k)?.state;
  const papers = list.filter((p) => state(p.key) !== "ready" && state(p.key) !== "not_needed").length;
  const meta = React.useMemo<Meta>(() => ({ project: project?.name ?? "Project", company: company || "Planza3D", date: formatDate(today()), revision: null }), [project?.name, company]);
  const head: Record<typeof st.now, [string, string]> = {
    draft: [against ? `${many(against, "point")} against the rules` : open.length ? `${many(open.length, "point")} left to look at` : "Ready for the architect", "Not handed in yet"],
    office: ["The office is checking", `Handed in on ${formatDate(st.since)}`],
    query: ["The office asks for changes", `Since ${formatDate(st.since)}`],
    approved: ["The permit is granted", `No. ${st.number}`],
    expired: ["The permit has run out", `It was valid until ${formatDate(st.valid_until)}`],
    rejected: ["The application was refused", `On ${formatDate(st.since)}`],
    done: ["The building is completed", `Permit no. ${st.number}`],
  };
  const good = page.may_build;
  const figures: [string, string, string][] = [
    [`${num(f.plot.area, 0)} m²`, "plot", f.plot.given ? `${num(f.plot.width)} × ${num(f.plot.depth)} m` : "to be confirmed"],
    [`${num(f.totals.covered, 0)} m²`, "built up", `covers ${num(f.totals.cover, 1)} % of the plot`],
    [String(open.length), "open checks", `${f.checks.length - open.length} of ${f.checks.length} fine`],
    [String(papers), "papers missing", `${list.length - papers} of ${list.length} ready`],
  ];
  return (
    <PageContainer className="space-y-4">
      <section className="side-menu overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-start gap-x-10 gap-y-6 p-5 sm:p-7">
          <div className="min-w-0 flex-1 basis-80">
            <p className={cn("flex items-center gap-2 text-sm font-medium", good ? "text-[#7fd6a4]" : ["query", "expired", "rejected"].includes(st.now) ? "text-[#ff9c94]" : "text-white/80")}>{good ? <BadgeCheck className="size-4" /> : <CircleAlert className="size-4" />} {head[st.now][1]}</p>
            <h1 className="font-display mt-1.5 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{head[st.now][0]}</h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              {good ? (st.now === "done" ? "Keep the permit and the certificate with the deed." : `Building may go on as in drawing set P${st.revision}${st.valid_until ? `, until ${formatDate(st.valid_until)}` : ""}.`) : "Construction may start only after the office has approved the drawings."}
              {" "}{f.place.name}{f.place.portal ? `, ${f.place.portal}` : ""}.
            </p>
          </div>
          <dl className="grid basis-full grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4 xl:basis-auto">{figures.map(([v, w, x]) => <div key={w} className="flex flex-col"><dt className="order-2 text-[13px] text-white/75">{w}</dt><dd className="font-display text-2xl font-semibold tabular-nums">{v}</dd><dd className="order-3 text-xs text-white/55">{x}</dd></div>)}</dl>
        </div>
        <div role="tablist" aria-label="Approval" className="flex gap-1 overflow-x-auto border-t border-white/10 px-2 [scrollbar-width:none] sm:px-4" onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!by) return;
          const n = VIEWS[(VIEWS.findIndex((v) => v.id === view) + by + VIEWS.length) % VIEWS.length].id;
          show(n);
          e.currentTarget.querySelector<HTMLElement>(`#tab-${n}`)?.focus();
        }}>
          {VIEWS.map((v) => {
            const n = v.id === "checks" ? open.length : v.id === "papers" ? papers : 0;
            return (
              <button key={v.id} id={`tab-${v.id}`} role="tab" aria-selected={view === v.id} aria-controls="permit-view" tabIndex={view === v.id ? 0 : -1} onClick={() => show(v.id)} className={cn("inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70", view === v.id ? "border-[#f7ce51] text-white" : "border-transparent text-white/70 hover:text-white")}>
                <v.icon className="size-4" /> {v.label}{n > 0 && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", v.id === "checks" && against ? "bg-[#ff9c94] text-[#3b0f0b]" : "bg-white/15")}>{n}</span>}
              </button>
            );
          })}
        </div>
      </section>
      {page.differs.length > 0 && <Callout tone="danger" title="The plans are not the approved ones any more">Changed since set P{st.revision}: {page.differs.join(", ")}. Build as approved, or have the change approved first.</Callout>}
      {draft.problem && <Callout tone="danger" title={draft.problem.lost ? "Your last change is not saved" : "This value cannot be right"} action={draft.problem.lost && <Button size="sm" variant="outline" onClick={() => draft.flush()}>Try again</Button>}>{draft.problem.text}</Callout>}
      <div id="permit-view" role="tabpanel" aria-labelledby={`tab-${view}`}>
        {view === "site" && <Site f={f} s={s} may={page.may_change} change={draft.change} settle={draft.settle} />}
        {view === "checks" && <Checks id={id} f={f} s={s} may={page.may_change} change={draft.change} go={(v) => show(v as View)} />}
        {view === "drawings" && <Drawings f={f} s={s} meta={meta} may={page.may_change} change={draft.change} />}
        {view === "details" && <Details f={f} s={s} may={page.may_change} change={draft.change} />}
        {view === "papers" && <Papers id={id} f={f} s={s} page={page} />}
        {view === "office" && <Track id={id} f={f} s={s} page={page} meta={meta} flush={draft.flush} />}
      </div>
      <p role="status" className={cn("pointer-events-none fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs shadow-lg transition-opacity", draft.dirty && !draft.problem ? "opacity-100" : "opacity-0")}>{draft.dirty && <><Loader2 className="size-3.5 animate-spin" /> Saving</>}</p>
    </PageContainer>
  );
}
