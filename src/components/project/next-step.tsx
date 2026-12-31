"use client";
// The way of a project from the plan to the site, and the one thing to do next.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Box, Calculator, Check, FileDown, HardHat, PencilRuler, Stamp } from "lucide-react";
import { may, useAuth, canEdit } from "@/lib/auth";
import { isOutdated } from "@/lib/estimate-status";
import { formatINRCompact } from "@/lib/format";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSite } from "@/lib/works/hooks";
import { usePlans } from "@/hooks/queries";
import { usePermitStatus } from "@/hooks/permit";
import { permitWord } from "@/components/permit/notice";
import { useBoqFlow } from "@/components/design/boq-flow";
import { structureReviewed } from "@/components/design/structure-review";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function NextStep({ project }: { project: Project }) {
  const { user } = useAuth();
  const plans = usePlans(project.id);
  const site = useSite(project.id);
  const permit = usePermitStatus(project.id).data;
  const boq = useBoqFlow(project.id, project, plans.data ?? []);
  const cost = may(user, "see_cost");
  const editable = canEdit(user);
  const base = `/projects/${project.id}`;

  if (plans.isPending || site.isPending) return <Skeleton className="h-36 rounded-xl" />;

  const list = plans.data ?? [];
  const drawn = list.some((p) => p.walls.length > 0);
  const rooms = list.reduce((n, p) => n + p.rooms.length, 0);
  const designed = list.reduce((n, p) => n + (p.designs ?? []).length, 0);
  const latest = project.latest_estimate;
  const stale = isOutdated(project, latest);
  const started = !!site.data?.started;
  const checked = structureReviewed(project);
  const report = latest ? `/report/${project.id}/${latest.id}?print=1` : null;

  const steps = [
    { icon: PencilRuler, title: "Floor plan", text: drawn ? `${many(list.length, "plan")}, ${many(rooms, "room")}` : list.length ? "Nothing drawn yet" : "Not there yet", href: `${base}/plans`, done: drawn },
    { icon: Box, title: "3D and rooms", text: designed ? `${many(designed, "room")} designed` : drawn ? "Walk through, choose looks" : "Follows from the plan", href: `/design/${project.id}`, done: designed > 0 },
    ...(cost
      ? [
          { icon: Calculator, title: "Cost", text: latest ? (stale ? "Plan changed since" : formatINRCompact(latest.grand_total)) : "Not calculated yet", href: `${base}/estimate`, done: !!latest && !stale },
          { icon: FileDown, title: "Quotation", text: started || project.status === "approved" ? "Agreed" : latest ? "PDF and Excel are ready" : "Follows from the cost", href: `${base}/estimate`, done: started || project.status === "approved" },
        ]
      : []),
    { icon: Stamp, title: "Building permit", text: permitWord(permit), href: `${base}/approval`, done: !!permit?.may_build && !permit.differs.length },
    { icon: HardHat, title: "Site", text: started ? "Work is going on" : "After the customer says yes", href: `${base}/progress`, done: started },
  ];

  const next = !drawn
    ? editable && {
        text: list.length ? "Draw the walls" : "Bring in the floor plan",
        why: "The 3D home, the materials and the cost are measured from it.",
        act: (
          <Button asChild>
            <Link href={list.length ? `/design/${project.id}` : `${base}/plans`}>
              {list.length ? "Open the drawing" : "Add the plan"} <ArrowRight />
            </Link>
          </Button>
        ),
      }
    : cost && editable && (!latest || (stale && !started))
      ? {
          text: latest ? "Calculate the cost again" : "Calculate the cost",
          why: latest ? "The plan or the requirements changed. The earlier figure is kept." : "Quantities come from the plan, prices from your rates.",
          act: (
            <Button onClick={boq.start} loading={boq.busy}>
              {!boq.busy && <Calculator />} {latest ? "Calculate again" : "Calculate the cost"}
            </Button>
          ),
        }
      : started
        ? {
            text: "Follow the work on site",
            why: "Stages, photos, payments and the customer's page.",
            act: (
              <Button asChild>
                <Link href={`${base}/progress`}>
                  Open the site <ArrowRight />
                </Link>
              </Button>
            ),
          }
        : report &&
          cost && {
            text: "Show it to the customer",
            why: "When they say yes, start the site.",
            act: (
              <>
                {editable && (
                  <Button variant="outline" asChild>
                    <Link href={`${base}/progress`}>
                      <HardHat /> They said yes
                    </Link>
                  </Button>
                )}
                <Button asChild>
                  <a href={report} target="_blank" rel="noopener">
                    <FileDown /> Quotation as PDF
                  </a>
                </Button>
              </>
            ),
          };

  return (
    <section aria-label="Steps of this project" className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <ol className={cn("grid grid-cols-1 gap-px bg-border", steps.length === 6 ? "sm:grid-cols-3 xl:grid-cols-6" : "sm:grid-cols-2 xl:grid-cols-4")}>
        {steps.map((s, i) => (
          <li key={s.title} className="bg-card">
            <Link href={s.href} className="flex h-full items-center gap-3 px-4 py-2.5 transition hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:items-start sm:py-4">
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold [&_svg]:size-3.5", s.done ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground")}>
                {s.done ? <Check aria-label="Done" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{s.title}</span>
                <span className="block text-xs text-muted-foreground">{s.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {next && (
        <div className="flex flex-col gap-3 border-t bg-primary-soft/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-semibold">Next: {next.text}.</span> <span className="text-muted-foreground">{next.why}</span>
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">{next.act}</div>
        </div>
      )}
      {cost && editable && latest && !started && !checked && (
        <p className="border-t px-4 py-2.5 text-[13px] text-muted-foreground">
          Columns, beams and footings use recommended sizes. No engineer has checked them yet.{" "}
          <Link href={`/design/${project.id}?check=structure`} className="font-medium text-foreground underline underline-offset-4">
            Check the structure
          </Link>
        </p>
      )}
      {boq.dialog}
    </section>
  );
}
