"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Box, Calculator, FileDown, PencilRuler, Plus, Search, Shapes } from "lucide-react";
import Image from "next/image";
import { canEdit, useAuth } from "@/lib/auth";
import { CATALOG } from "@/lib/design/catalog";
import { useProjects } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { ProjectCard } from "@/components/projects/project-card";
import { StartDialog } from "@/components/projects/start-dialog";

const STEPS = [
  { icon: PencilRuler, title: "Design in 2D", text: "Place walls, doors and windows, then add furniture and landscaping." },
  { icon: Box, title: "See it in 3D", text: "The whole building, floor by floor, with sun, shadows and materials." },
  { icon: Calculator, title: "Calculate the BOQ", text: "Quantities and costs measured straight from your drawing." },
  { icon: FileDown, title: "Download the report", text: "A presentation-ready PDF with drawings, renders and the full BOQ." },
];

export default function DesignHome() {
  const projects = useProjects();
  const editable = canEdit(useAuth().user);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [shown, setShown] = React.useState(8);
  const list = React.useMemo(() => {
    const all = projects.data ?? [];
    const term = q.trim().toLowerCase();
    return term ? all.filter((p) => `${p.name} ${p.client_name ?? ""} ${p.city ?? ""}`.toLowerCase().includes(term)) : all;
  }, [projects.data, q]);

  return (
    <PageContainer>
      {/* hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#344250] bg-[#101821] p-6 text-white sm:p-9">
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-3xl font-extrabold tracking-[-0.035em] sm:text-5xl">Design studio</h1>
            <p className="mt-3 max-w-xl text-sm text-white/80 sm:text-base">
              Draw a floor plan, furnish the rooms and walk through your design in 3D.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {editable && <Button size="lg" onClick={() => setOpen(true)}>
                <Plus /> New design
              </Button>}
              <Button size="lg" variant="outline" asChild className="border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white">
                <Link href="/planner">
                  <Shapes /> Plan maker
                </Link>
              </Button>
              <Button size="lg" variant="ghost" asChild className="text-white hover:bg-white/15 hover:text-white">
                <a href="#designs">
                  Open a saved design <ArrowRight />
                </a>
              </Button>
            </div>
          </div>
          <div className="relative mx-auto aspect-[2/1] w-full max-w-xl bg-[url('/brand/hero/dimensions-dark.svg')] bg-contain bg-no-repeat">
            <Image src="/brand/hero/courtyard-night.png" fill sizes="(min-width:1024px) 38vw, 86vw" className="object-contain" alt="Illustration of a furnished courtyard house at night" />
          </div>
        </div>
      </section>

      {/* how it works */}
      <ol className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative rounded-2xl border bg-card p-4 shadow-sm">
            <span className="absolute right-4 top-4 text-xs font-semibold text-muted-foreground">0{i + 1}</span>
            <span className="mb-3 flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
              <s.icon className="size-4" />
            </span>
            <p className="text-sm font-semibold">{s.title}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ol>

      {/* designs */}
      <section id="designs" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Your designs</h2>
            <p className="text-sm text-muted-foreground">Every project can be opened in the studio. {CATALOG.length} library items available.</p>
          </div>
          <label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder="Search designs" className="pl-9" aria-label="Search designs" />
          </label>
        </div>
        {projects.isError ? (
          <ErrorState error={projects.error} onRetry={() => projects.refetch()} title="Couldn't load designs" />
        ) : projects.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {editable && !q.trim() && <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-muted-foreground transition hover:border-primary hover:bg-primary-soft/40 hover:text-primary"
            >
              <Plus className="size-6" />
              <span className="text-sm font-medium">Start a new design</span>
            </button>}
            {!list.length && <p className="self-center px-4 text-sm text-muted-foreground">
              {q.trim() ? "No designs match your search." : "Saved designs will appear here."}
            </p>}
            {(q.trim() ? list : list.slice(0, shown)).map((p) => (
              <ProjectCard key={p.id} project={p} typeLabel="No client yet" to="design" />
            ))}
          </div>
        )}
        {!q.trim() && list.length > shown && (
          <div className="mt-6 text-center">
            <Button variant="outline" onClick={() => setShown(shown + 12)}>Show more designs</Button>
          </div>
        )}
      </section>
      {editable && <StartDialog open={open} onOpenChange={setOpen} begin="draw" />}
    </PageContainer>
  );
}
