"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Box, Calculator, FileDown, Layers, PencilRuler, Plus, Search, Sparkles } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { formatINRCompact, toNumber } from "@/lib/format";
import { CATALOG, CATALOG_BY_ID } from "@/lib/design/catalog";
import { ItemThumb } from "@/lib/design/render2d";
import { useProjects } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STEPS = [
  { icon: PencilRuler, title: "Design in 2D", text: "Walls, doors, windows, rooms and 70+ library items – gates, cars, gardens, furniture." },
  { icon: Box, title: "See it in 3D", text: "The whole building, floor by floor, with sun, shadows and materials." },
  { icon: Calculator, title: "Calculate the BOQ", text: "Quantities and costs measured straight from your drawing." },
  { icon: FileDown, title: "Download the report", text: "A presentation-ready PDF with drawings, renders and the full BOQ." },
];

const SHOWCASE = ["car-sedan", "tree", "gate-double", "sofa-l", "bed-king", "dining-6", "pool", "stair-dogleg"];

export default function DesignHome() {
  const projects = useProjects();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const list = React.useMemo(() => {
    const all = projects.data ?? [];
    const term = q.trim().toLowerCase();
    return term ? all.filter((p) => `${p.name} ${p.client_name ?? ""} ${p.city ?? ""}`.toLowerCase().includes(term)) : all;
  }, [projects.data, q]);

  return (
    <PageContainer>
      {/* hero */}
      <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <Sparkles className="size-3.5" /> Design studio
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Draw it. See it in 3D. Price it.</h1>
            <p className="mt-3 max-w-xl text-sm text-white/80 sm:text-base">
              Plan every floor, furnish it, add gates, cars and gardens, walk around it in 3D – then get a priced bill of quantities and a polished PDF in one click.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => setOpen(true)} className="bg-white text-indigo-700 shadow-lg hover:bg-white/90">
                <Plus /> New design
              </Button>
              <Button size="lg" variant="ghost" asChild className="text-white hover:bg-white/15 hover:text-white">
                <a href="#designs">
                  Open a saved design <ArrowRight />
                </a>
              </Button>
            </div>
          </div>
          <div className="hidden grid-cols-4 gap-3 lg:grid">
            {SHOWCASE.map((id) => {
              const item = CATALOG_BY_ID.get(id);
              return item ? (
                <div key={id} className="flex aspect-square items-center justify-center rounded-2xl bg-white/95 p-2 shadow-lg transition hover:-translate-y-1" title={item.name}>
                  <ItemThumb item={item} size={72} />
                </div>
              ) : null;
            })}
          </div>
        </div>
      </section>

      {/* how it works */}
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <h2 className="text-lg font-semibold">Your designs</h2>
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
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-muted-foreground transition hover:border-primary hover:bg-primary-soft/40 hover:text-primary"
            >
              <Plus className="size-6" />
              <span className="text-sm font-medium">Start a new design</span>
            </button>
            {list.map((p) => (
              <Link
                key={p.id}
                href={`/design/${p.id}`}
                className="group relative flex min-h-40 flex-col overflow-hidden rounded-2xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg"
              >
                <div className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full bg-gradient-to-br from-indigo-500/15 to-fuchsia-500/10 transition group-hover:scale-125" />
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow">
                    <Layers className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{[p.client_name, p.city].filter(Boolean).join(" · ") || "No client yet"}</p>
                  </div>
                </div>
                <div className="mt-auto flex items-end justify-between pt-6">
                  <div className="text-xs text-muted-foreground">
                    {p.floors ? `${p.floors} ${p.floors === 1 ? "storey" : "storeys"}` : "Draft"}
                    {p.latest_total && <span className="ml-2 font-medium text-foreground">{formatINRCompact(toNumber(p.latest_total) ?? 0)}</span>}
                  </div>
                  <span className="flex items-center gap-1 text-xs font-medium text-primary">
                    Open studio <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
      <NewDesignDialog open={open} onOpenChange={setOpen} />
    </PageContainer>
  );
}

function NewDesignDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [name, setName] = React.useState("");
  const [client, setClient] = React.useState("");
  const create = useMutation({
    mutationFn: () => api.projects.create({ name: name.trim(), client_name: client.trim() || undefined }),
    onSuccess: (p) => {
      qc.setQueryData(qk.projects.detail(p.id), p);
      qc.invalidateQueries({ queryKey: qk.projects.list() });
      router.push(`/design/${p.id}`);
    },
    onError: (e) => toast.error("Couldn't create the design", { description: errorMessage(e) }),
  });
  const valid = name.trim().length >= 2;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) create.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>New design</DialogTitle>
            <DialogDescription>Just a name to start. You&apos;ll land on an empty ground floor, ready to draw.</DialogDescription>
          </DialogHeader>
          <Field label="Design name" htmlFor="nd-name">
            <Input id="nd-name" autoFocus value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="e.g. Sharma Residence – G+2" />
          </Field>
          <Field label="Client" htmlFor="nd-client" optional>
            <Input id="nd-client" value={client} onChange={(e) => setClient(e.currentTarget.value)} placeholder="e.g. Mr. R. Sharma" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid} loading={create.isPending}>
              Open the studio {!create.isPending && <ArrowRight />}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
