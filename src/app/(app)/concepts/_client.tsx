"use client";
// Pick a home and a room; the concept panel opens inside that room in 3D.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, ImagePlus, IndianRupee, MessageSquareText } from "lucide-react";
import type { FloorPlan, Room } from "@/lib/types";
import { polygonArea } from "@/lib/geometry";
import { canDesign, designOf } from "@/lib/design/room-design";
import { usePlans, useProjects } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";

const STEPS = [
  { icon: ImagePlus, title: "Show or say what you like", text: "A photo, a video, or one sentence such as “Italian kitchen in walnut”." },
  { icon: MessageSquareText, title: "Ask for changes", text: "“Sage green cabinets, open shelves.” Only what you name changes; every version stays." },
  { icon: IndianRupee, title: "Keep it, priced", text: "The design is built at the real size of your room, and the BOQ follows." },
];

/** The floor with this room picked out. */
function RoomMap({ plan, room }: { plan: FloorPlan; room: Room }) {
  const xs = plan.walls.flatMap((w) => [w.start.x, w.end.x]);
  const ys = plan.walls.flatMap((w) => [w.start.y, w.end.y]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return (
    <svg viewBox={`${x0 - 0.3} ${-y1 - 0.3} ${x1 - x0 + 0.6} ${y1 - y0 + 0.6}`} className="h-28 w-full" aria-hidden>
      <polygon points={room.polygon.map((p) => `${p.x},${-p.y}`).join(" ")} className="fill-primary/80" />
      {plan.walls.map((w) => (
        <line key={w.id} x1={w.start.x} y1={-w.start.y} x2={w.end.x} y2={-w.end.y} strokeWidth={w.thickness} strokeLinecap="square" className="stroke-foreground/70" />
      ))}
    </svg>
  );
}

export default function ConceptsPage() {
  const projects = useProjects();
  const [picked, setPicked] = React.useState<string | null>(null);
  const list = projects.data ?? [];
  const id = picked ?? list.find((p) => p.floors)?.id ?? list[0]?.id ?? "";

  return (
    <PageContainer>
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-extrabold tracking-[-0.035em] sm:text-4xl">Room concepts</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">See a design you like inside your own home, change it in your own words, and know what it costs.</p>
      </header>
      <ol className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] max-md:[&>li]:w-[80%] max-md:[&>li]:shrink-0 max-md:[&>li]:snap-start md:mx-0 md:grid md:grid-cols-3 md:px-0">
        {STEPS.map((s) => (
          <li key={s.title} className="flex gap-3 rounded-xl border bg-card p-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
              <s.icon className="size-4" />
            </span>
            <span>
              <span className="block text-sm font-semibold">{s.title}</span>
              <span className="mt-0.5 block text-[13px] text-muted-foreground">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      {projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} title="Couldn't load your projects" />
      ) : projects.isPending ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !list.length ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <p>A concept needs a floor plan to stand in.</p>
          <Button asChild className="mt-3">
            <Link href="/projects?new=1">Start with a floor plan</Link>
          </Button>
        </div>
      ) : (
        <section className="space-y-4">
          <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
            Home
            <select value={id} onChange={(e) => setPicked(e.currentTarget.value)} className="h-9 min-w-60 max-w-full rounded-md border bg-card px-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.name, p.city].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </label>
          <Rooms key={id} projectId={id} />
        </section>
      )}
    </PageContainer>
  );
}

function Rooms({ projectId }: { projectId: string }) {
  const plans = usePlans(projectId);
  if (plans.isError) return <ErrorState error={plans.error} onRetry={() => plans.refetch()} title="Couldn't load the floor plans" />;
  if (plans.isPending)
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-52 rounded-xl" />
        ))}
      </div>
    );
  const rooms = plans.data.flatMap((plan) => plan.rooms.filter((r) => canDesign(r.kind) && r.polygon.length >= 3).map((room) => ({ plan, room })));
  if (!rooms.length)
    return (
      <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        <p>This home has no rooms marked on its plan yet.</p>
        <Button asChild variant="outline" className="mt-3">
          <Link href={`/design/${projectId}`}>Mark the rooms in 2D</Link>
        </Button>
      </div>
    );
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
      {rooms.map(({ plan, room }) => {
        const d = designOf(plan, room.id);
        const k = d?.kitchen;
        const colours = d && [d.wall.color, k?.lower_finish.color ?? d.feature.color, k?.counter.color ?? d.floor?.color, k?.upper_finish.color ?? d.furniture[0]?.color, d.accent].filter((c): c is string => !!c);
        return (
          <Link key={`${plan.id}${room.id}`} href={`/design/${projectId}?concept=${encodeURIComponent(room.id)}&floor=${plan.id}`} className="group flex flex-col rounded-xl border bg-card p-4 transition hover:border-primary/50 hover:shadow-md">
            <RoomMap plan={plan} room={room} />
            <span className="mt-3 flex items-baseline justify-between gap-2">
              <span className="truncate font-semibold">{room.name}</span>
              <span className="tabular shrink-0 text-xs text-muted-foreground">{polygonArea(room.polygon).toFixed(1)} m²</span>
            </span>
            {plans.data.length > 1 && <span className="text-xs text-muted-foreground">{plan.name}</span>}
            <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{d ? d.summary : "Not designed yet"}</span>
            {colours && (
              <span className="mt-2 flex h-3 overflow-hidden rounded-full border" aria-hidden>
                {colours.map((c, i) => (
                  <span key={i} className="flex-1" style={{ background: c }} />
                ))}
              </span>
            )}
            <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-primary">
              {d ? "Change this design" : "Design this room"} <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
