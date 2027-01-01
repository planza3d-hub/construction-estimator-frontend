"use client";
// Pick a home and see it with every look; the front opens in 3D from here.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, ImagePlus, Ruler } from "lucide-react";
import { useProject, usePlans, useProjects } from "@/hooks/queries";
import { FrontDrawing, FrontSvg } from "@/components/design/front-drawing";
import { PageContainer } from "@/components/layout/page";
import { heightsFromIntake } from "@/components/plan3d/model";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { applyFront, frontOf } from "@/lib/design/front-apply";
import { fitFront } from "@/lib/design/front-fit";
import { FRONT_LOOKS } from "@/lib/design/front-looks";
import { measureFront } from "@/lib/design/front-sheet";
import { storeys } from "@/lib/design/storeys";

export default function FrontsPage() {
  const projects = useProjects();
  const [picked, setPicked] = React.useState<string | null>(null);
  const list = projects.data ?? [];
  const id = picked ?? list.find((p) => p.floors)?.id ?? list[0]?.id ?? "";
  return (
    <PageContainer>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-extrabold tracking-[-0.035em] sm:text-4xl">Front elevation</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Show a photo of a house front you love, or say it in words. It is laid out on your own walls, windows and balconies, drawn to scale and added to the BOQ.</p>
        </div>
        {list.length > 0 && (
          <label className="flex max-w-full items-center gap-2 text-sm font-medium">
            Home
            <select value={id} onChange={(e) => setPicked(e.currentTarget.value)} className="h-9 min-w-0 max-w-72 flex-1 rounded-md border bg-card px-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.name, p.city].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} title="Couldn't load your projects" />
      ) : projects.isPending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : !list.length ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <p>A front needs a house to stand on.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/projects?new=1">Start with a floor plan</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/planner">I only have a plot</Link>
            </Button>
          </div>
        </div>
      ) : (
        <Home key={id} id={id} />
      )}
    </PageContainer>
  );
}

function Home({ id }: { id: string }) {
  const project = useProject(id);
  const plans = usePlans(id);
  const [open, setOpen] = React.useState(false);
  const intake = project.data?.intake;
  const made = React.useMemo(() => {
    if (!plans.data?.length) return null;
    const heights = heightsFromIntake(intake);
    const kept = frontOf(plans.data);
    const bare = storeys(applyFront(plans.data, null), intake);
    const sheet = measureFront(bare, heights, kept?.side);
    if (!sheet) return null;
    return {
      kept,
      now: kept && fitFront(kept, storeys(plans.data, intake), heights),
      looks: FRONT_LOOKS.map((look) => ({ look, front: fitFront(look.make(sheet), bare, heights) })),
    };
  }, [plans.data, intake]);

  if (plans.isError) return <ErrorState error={plans.error} onRetry={() => plans.refetch()} title="Couldn't load the floor plans" />;
  if (plans.isPending || project.isPending) return <Skeleton className="h-80 rounded-2xl" />;
  if (!made)
    return (
      <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        <p>This home has no walls drawn yet. Its front follows from the plan.</p>
        <Button asChild variant="outline" className="mt-3">
          <Link href={`/design/${id}`}>Draw the plan</Link>
        </Button>
      </div>
    );
  const main = made.now ?? made.looks[0].front;
  return (
    <div className="space-y-6">
      <section className="grid overflow-hidden rounded-2xl border bg-card lg:grid-cols-[1.5fr_1fr]">
        <Link href={`/design/${id}?front=${made.kept ? 1 : made.looks[0].look.id}`} aria-label="Open this front in 3D" className="flex h-64 items-end bg-gradient-to-b from-sky-200 to-sky-50 sm:h-88 dark:from-slate-700 dark:to-slate-800">
          {main && <FrontSvg front={main} plain className="h-full w-full" />}
        </Link>
        <div className="flex flex-col justify-center gap-4 p-5 sm:p-7">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{made.kept ? "The front you kept" : "Your house, seen from the street"}</h2>
            <p className="text-sm text-muted-foreground">{made.kept ? made.kept.summary : "This is one idea on your own plan. Bring a picture, describe your own, or pick a look below."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/design/${id}?front=1`}>
                {made.kept ? <Building2 /> : <ImagePlus />} {made.kept ? "Change it in 3D" : "Use a photo or my words"}
              </Link>
            </Button>
            {made.now && (
              <Button variant="outline" onClick={() => setOpen(true)}>
                <Ruler /> Drawing
              </Button>
            )}
          </div>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">{made.looks.length} looks on this house</h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {made.looks.map(({ look, front }) => (
            <li key={look.id}>
              <Link href={`/design/${id}?front=${look.id}`} className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:hover:translate-y-0">
                <span className="flex h-32 items-end bg-gradient-to-b from-sky-200 to-sky-50 sm:h-40 dark:from-slate-700 dark:to-slate-800">{front && <FrontSvg front={front} plain className="h-full w-full" />}</span>
                <span className="flex flex-1 flex-col p-3">
                  <span className="text-sm font-semibold">{look.name}</span>
                  <span className="mt-0.5 text-xs text-muted-foreground">{look.about}</span>
                  <span className="mt-auto flex items-center gap-1 pt-2 text-xs font-medium text-primary">
                    See it in 3D <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {made.now && open && <FrontDrawing front={made.now} title={project.data?.name ?? "House"} open={open} onOpenChange={setOpen} />}
    </div>
  );
}
