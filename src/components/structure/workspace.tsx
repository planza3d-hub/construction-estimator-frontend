"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, BadgeCheck, Box, ClipboardCheck, FileStack, Hammer, PencilRuler, RefreshCw, SlidersHorizontal, Weight } from "lucide-react";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { usePlans, useProject } from "@/hooks/queries";
import { useDraft } from "@/hooks/structure-live";
import { useStructure, useStructureChange } from "@/hooks/structure";
import { errorMessage } from "@/lib/api";
import { useCompany } from "@/lib/documents/hooks";
import { formatDate } from "@/lib/format";
import { structure } from "@/lib/structure/api";
import { drawings } from "@/lib/structure/drawings";
import { builtArea, num, totalConcrete, totalSteel } from "@/lib/structure/read";
import type { Meta } from "@/lib/structure/sheet";
import type { Page, Settings } from "@/lib/structure/types";
import { cn } from "@/lib/utils";
import { Approval } from "./approval";
import { Model } from "./model";
import { Drawings } from "./sheets";
import { Steel } from "./steel";
import { Values } from "./values";

const VIEWS = [
  { id: "model", label: "Model", icon: Box },
  { id: "drawings", label: "Drawings", icon: FileStack },
  { id: "values", label: "Design values", icon: SlidersHorizontal },
  { id: "steel", label: "Steel and concrete", icon: Weight },
  { id: "approval", label: "Approval", icon: ClipboardCheck },
] as const;
type View = (typeof VIEWS)[number]["id"];

export function StructureWorkspace({ id }: { id: string }) {
  const page = useStructure(id);
  const plans = usePlans(id);
  if (page.isPending || plans.isPending) return <PageContainer><Skeleton className="h-52 rounded-xl" /><Skeleton className="h-[60dvh] rounded-xl" /></PageContainer>;
  if (page.isError) return <PageContainer><ErrorState error={page.error} onRetry={() => page.refetch()} /></PageContainer>;
  if (plans.isError) return <PageContainer><ErrorState error={plans.error} onRetry={() => plans.refetch()} /></PageContainer>;
  return page.data.design ? <Made id={id} page={page.data} /> : <Start id={id} page={page.data} drawn={plans.data.length > 0} />;
}

// ---------------------------------------------------------------- before the first design

const DOES = [
  ["Loads", "Walls, floors, people, tank, wind and earthquake for the place of the project."],
  ["Frame", "Columns inside the walls, clear of doors and windows. Beams and slabs between them."],
  ["Design", "Every footing, column, beam, slab and stair in all load combinations, larger until each check passes."],
  ["Drawings", "Foundation, framing, steel, schedules, details and the bar list, ready to print or open in CAD."],
];

function Start({ id, page, drawn }: { id: string; page: Page; drawn: boolean }) {
  const run = useStructureChange<void>(id, () => structure.run(id, { note: "First design" }), { quiet: true });
  return (
    <PageContainer>
      <section className="side-menu overflow-hidden rounded-xl">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:p-14">
          <div className="flex flex-col items-start justify-center">
            <h1 className="font-display text-balance text-3xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">The bones of the building, from your plans</h1>
            <p className="mt-4 max-w-lg text-pretty text-[15px] leading-relaxed text-white/75">The app designs the concrete frame to the Indian codes and draws every sheet the site needs. Your engineer checks, changes and signs it.</p>
            {!drawn ? (
              <Button asChild size="lg" className="mt-7"><Link href={`/projects/${id}/plans`}><PencilRuler /> Draw the plans first</Link></Button>
            ) : page.may_change ? (
              <Button size="lg" className="mt-7" loading={run.isPending} onClick={() => run.mutate()}>{!run.isPending && <Hammer />}{run.isPending ? "Designing every member…" : "Design the structure"}</Button>
            ) : (
              <p className="mt-7 text-sm text-white/75">Someone who can edit projects has to make the design.</p>
            )}
            {run.isError && <Callout tone="danger" className="mt-5 max-w-lg" title="The structure could not be designed">{errorMessage(run.error)}<Link className="mt-2 block font-medium underline underline-offset-2" href={`/projects/${id}/requirements`}>Open the requirements</Link></Callout>}
          </div>
          <Frame busy={run.isPending} />
        </div>
      </section>
      <ol className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">{DOES.map(([t, w]) => <li key={t} className="bg-card p-5"><h2 className="font-semibold">{t}</h2><p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{w}</p></li>)}</ol>
    </PageContainer>
  );
}

/** A small frame that draws itself, again and again while the app works. */
function Frame({ busy }: { busy: boolean }) {
  const P = (x: number, y: number, z: number) => `${250 + (x - y) * 52} ${318 + (x + y) * 26 - z * 70}`;
  const lines: string[] = [];
  for (let x = 0; x <= 3; x++) for (let y = 0; y <= 2; y++) lines.push(`M${P(x, y, 0)}L${P(x, y, 3)}`);
  for (let z = 1; z <= 3; z++) {
    for (let y = 0; y <= 2; y++) lines.push(`M${P(0, y, z)}L${P(3, y, z)}`);
    for (let x = 0; x <= 3; x++) lines.push(`M${P(x, 0, z)}L${P(x, 2, z)}`);
  }
  const pads: string[] = [];
  for (let x = 0; x <= 3; x++) for (let y = 0; y <= 2; y++) pads.push(`M${P(x - 0.25, y - 0.25, 0)}L${P(x + 0.25, y - 0.25, 0)}L${P(x + 0.25, y + 0.25, 0)}L${P(x - 0.25, y + 0.25, 0)}Z`);
  return (
    <svg viewBox="100 60 380 400" className="mx-auto w-full max-w-md" aria-hidden>
      {pads.map((p, i) => <path key={i} d={p} fill="#f7ce51" fillOpacity={0.9} />)}
      {lines.map((l, i) => <path key={i} d={l} pathLength={1} fill="none" stroke={i < 12 ? "#ffffff" : "#86bbf5"} strokeWidth={i < 12 ? 4 : 2.6} strokeLinecap="round" className={cn("frame-line", busy && "frame-busy")} style={{ animationDelay: `${i * 0.05}s` }} />)}
    </svg>
  );
}

// ---------------------------------------------------------------- the design

function Made({ id, page }: { id: string; page: Page }) {
  const d = page.design!;
  const latest = page.revisions[0];
  const project = useProject(id).data;
  const drawn = usePlans(id).data;
  const plans = React.useMemo(() => drawn ?? [], [drawn]);
  const company = useCompany().data?.name;
  const asked = useSearchParams().get("view");
  const [view, setView] = React.useState<View>(VIEWS.some((v) => v.id === asked) ? (asked as View) : "model");
  const show = (v: View) => {
    setView(v);
    const url = new URL(window.location.href);
    if (v === "model") url.searchParams.delete("view");
    else url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
  };
  const run = useStructureChange<{ settings?: Settings; note?: string }>(id, (b) => structure.run(id, b), { done: "The structure is designed" });
  const draft = useDraft(page.settings, id);
  const keep = (note: string) => draft.draft && run.mutate({ settings: { ...draft.draft, confirmed: page.settings.confirmed }, note }, { onSuccess: draft.clear });
  const unsaved = !!draft.draft;
  React.useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);
  const confirm = useStructureChange<Settings>(id, (s) => structure.save(id, s));
  const stale = page.changed.length > 0;
  const signed = !!latest.approved_at && !stale;
  const place = project?.intake?.location;
  const meta = React.useMemo<Meta>(() => ({
    project: project?.name ?? "Project",
    client: project?.client_name,
    place: [place?.city, place?.state_code].filter(Boolean).join(", "),
    company: company || "Planza3D",
    revision: latest.revision,
    date: formatDate(latest.at),
    approved: signed ? { engineer: latest.engineer!, registration: latest.registration!, date: formatDate(latest.approved_at) } : null,
  }), [project?.name, project?.client_name, place?.city, place?.state_code, company, latest, signed]);
  const sheets = React.useMemo(() => drawings(d, plans), [d, plans]);
  const stops = d.remarks.filter((r) => r.weight === "stop").length;
  const facts: [string, string, string][] = [
    [num(d.balance.members), "members", `${num(d.balance.checks)} checks`],
    [`${num(totalConcrete(d), 1)} m³`, "concrete", `${(totalConcrete(d) / Math.max(builtArea(d), 1)).toFixed(2)} m³ per m²`],
    [`${num(totalSteel(d))} kg`, "steel", `${num(totalSteel(d) / Math.max(builtArea(d), 1), 1)} kg per m²`],
    [`${num(d.balance.applied)} kN`, "goes in at the top", `${num(d.balance.reactions)} kN comes out at the soil`],
  ];
  return (
    <PageContainer className="space-y-4">
      <section className="side-menu overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-start gap-x-10 gap-y-6 p-5 sm:p-7">
          <div className="min-w-0 flex-1 basis-80">
            <p className={cn("flex items-center gap-2 text-sm font-medium", signed ? "text-[#7fd6a4]" : d.ok ? "text-white/80" : "text-[#ff9c94]")}>{signed ? <><BadgeCheck className="size-4" /> Approved by {latest.engineer}</> : d.ok ? `Revision ${latest.revision}, not approved yet` : <><AlertTriangle className="size-4" /> Revision {latest.revision} has {stops} problem{stops === 1 ? "" : "s"} to solve</>}</p>
            <h1 className="font-display mt-1.5 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{d.ok ? "Every member passes" : "Some members do not pass"}</h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">{d.columns.length} columns, {d.basis.ductile ? "ductile frame" : "ordinary frame"} in earthquake zone {["II", "II", "II", "III", "IV", "V"][d.basis.zone]}, soil {num(d.basis.sbc)} kN/m². {d.balance.combinations} load combinations.</p>
          </div>
          <dl className="grid basis-full grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4 xl:basis-auto">{facts.map(([v, w, s]) => <div key={w} className="flex flex-col"><dt className="order-2 text-[13px] text-white/75">{w}</dt><dd className="font-display order-1 whitespace-nowrap text-xl font-semibold tabular-nums sm:text-2xl">{v}</dd><dd className="order-3 text-xs text-white/55">{s}</dd></div>)}</dl>
        </div>
        <div role="tablist" aria-label="Structure" className="flex gap-1 overflow-x-auto border-t border-white/10 px-2 [scrollbar-width:none] sm:px-4" onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!by) return;
          const n = VIEWS[(VIEWS.findIndex((v) => v.id === view) + by + VIEWS.length) % VIEWS.length].id;
          show(n);
          e.currentTarget.querySelector<HTMLElement>(`#tab-${n}`)?.focus();
        }}>
          {VIEWS.map((v) => <button key={v.id} id={`tab-${v.id}`} role="tab" aria-selected={view === v.id} aria-controls="structure-view" tabIndex={view === v.id ? 0 : -1} onClick={() => show(v.id)} className="inline-flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f7ce51] aria-selected:border-[#f7ce51] aria-selected:text-white"><v.icon className="size-4" />{v.label}{v.id === "drawings" && <span className="text-xs font-normal text-white/55">{sheets.length}</span>}</button>)}
        </div>
      </section>
      {stale && <Callout tone="warning" title="This design is older than the project" action={page.may_change && <Button size="sm" loading={run.isPending} onClick={() => run.mutate({ note: "After changes" })}>{!run.isPending && <RefreshCw />} Design again</Button>}>{page.changed.join(". ")}.</Callout>}
      <div id="structure-view" role="tabpanel" aria-labelledby={`tab-${view}`}>
        {unsaved && !["model", "values"].includes(view) && <Callout tone="info" className="mb-4" title="Your changes are not in here yet" action={<Button size="sm" variant="outline" onClick={() => show("model")}>Back to the changes</Button>}>This is the saved revision {latest.revision}. Keep the changes first.</Callout>}
        {view === "model" && <Model id={id} d={d} plans={plans} saved={page.settings} draft={draft} may={page.may_change} busy={run.isPending} onKeep={keep} />}
        {view === "drawings" && <Drawings d={d} sheets={sheets} meta={meta} />}
        {view === "values" && <Values d={d} settings={page.settings} may={page.may_change} change={draft} busy={run.isPending} onKeep={keep} onConfirm={(k, on) => confirm.mutate({ ...page.settings, confirmed: on ? [...page.settings.confirmed, k] : page.settings.confirmed.filter((x) => x !== k) })} />}
        {view === "steel" && <Steel d={d} meta={meta} />}
        {view === "approval" && <Approval id={id} page={page} onValues={() => show("values")} />}
      </div>
    </PageContainer>
  );
}
