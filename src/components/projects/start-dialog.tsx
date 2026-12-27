"use client";
// The one way to begin: a drawing, a plot, or an empty sheet. Everything the
// cost needs beyond that starts from recommended values.
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, FileCheck2, FileUp, PencilRuler, Shapes } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import { normalizeIntake } from "@/lib/intake";
import { freeName, handOver, nameFromFile } from "@/lib/new-project";
import { qk } from "@/lib/query-keys";
import { useEnquiry } from "@/lib/marketing/hooks";
import { cn } from "@/lib/utils";
import { useIntakeOptions, useLocations, useProjects } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropzone } from "@/components/ui/dropzone";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const DRAWINGS = ".dwg,.dxf,.pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";
export const isPicture = (f: File) => /\.(png|jpe?g|webp)$/i.test(f.name);

const way = "grid h-full w-full grid-cols-[auto_1fr] content-start gap-x-3 rounded-xl border p-3 text-left sm:flex sm:flex-col sm:items-start sm:gap-0.5 sm:p-3 transition hover:border-foreground/30 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Way({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <>
      <span className="row-span-2 flex size-9 sm:mb-2 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground [&_svg]:size-4.5">{icon}</span>
      <span className="text-sm font-semibold">{title}</span>
      <span className="text-[13px] leading-snug text-muted-foreground">{text}</span>
    </>
  );
}

export function StartDialog({ open, onOpenChange, begin = "drawing", leadId = null }: { open: boolean; onOpenChange: (o: boolean) => void; begin?: "drawing" | "draw"; leadId?: string | null }) {
  const { user } = useAuth();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">{!canEdit(user) ? <DialogHeader><DialogTitle>Projects are started by an estimator</DialogTitle><DialogDescription>Your role can open every project but not start one. An administrator can change your role.</DialogDescription></DialogHeader> : open && <Start begin={begin} leadId={leadId} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function Start({ begin, leadId, onClose }: { begin: "drawing" | "draw"; leadId: string | null; onClose: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const projects = useProjects();
  const locations = useLocations();
  const options = useIntakeOptions();
  const [mode, setMode] = React.useState(begin);
  const [file, setFile] = React.useState<File | null>(null);
  const [typed, setTyped] = React.useState<string | null>(null);
  const [ownClient, setClient] = React.useState<string | null>(null);
  const { lead, link } = useEnquiry(leadId);
  const client = ownClient ?? lead?.name ?? "";
  const [place, setPlace] = React.useState<{ state: string | null; city: string | null } | null>(null);
  const [subtype, setSubtype] = React.useState<string | null>("independent_house");

  // most work of a company is in one town: start with the last one
  const last = React.useMemo(() => [...(projects.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).find((p) => p.city && p.state_code), [projects.data]);
  // the town in the enquiry, else the last one
  const town = lead?.city?.trim().toLowerCase();
  const from = town ? locations.data?.states.flatMap((s) => s.cities.map((c) => ({ state: s.code, city: c.name }))).find((c) => c.city.toLowerCase() === town) : undefined;
  const { state, city } = place ?? from ?? { state: last?.state_code ?? null, city: last?.city ?? null };
  const name = typed ?? (lead ? freeName(`${lead.name} home`, projects.data) : file ? freeName(nameFromFile(file.name), projects.data) : "");

  const states = locations.data?.states ?? [];
  const cities = states.find((s) => s.code === state)?.cities ?? [];
  const types = options.data?.property_subtype ?? [];
  const groups = options.data?.property_category ?? [];

  const create = useMutation({
    mutationFn: async () => {
      const type = subtype ?? "independent_house";
      const intake = normalizeIntake(await api.reference.defaults(type));
      intake.location = { ...intake.location, state_code: state, city, district: cities.find((c) => c.name === city)?.district ?? null };
      intake.property = { ...intake.property, subtype: type, category: types.find((t) => t.value === type)?.category ?? intake.property.category };
      // floors are counted from the plans when they come
      intake.building = { ...intake.building, floors_above_ground: 1 };
      return api.projects.create({ name: name.trim(), client_name: client.trim() || undefined, intake });
    },
    onSuccess: (p) => {
      void link(p.id);
      qc.setQueryData(qk.projects.detail(p.id), p);
      qc.invalidateQueries({ queryKey: qk.projects.list() });
      if (mode === "drawing" && file) {
        handOver(p.id, file);
        router.push(`/projects/${p.id}/plans`);
      } else router.push(`/design/${p.id}`);
    },
    onError: (e) => toast.error("Couldn't start the project", { description: errorMessage(e) }),
  });
  const ready = name.trim().length >= 2 && (mode === "draw" || !!file);

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !create.isPending) create.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>Start a project</DialogTitle>
        <DialogDescription>{lead ? `For ${lead.name}. What do you have?` : "What do you have?"}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        <button type="button" aria-pressed={mode === "drawing"} onClick={() => setMode("drawing")} className={cn(way, mode === "drawing" && "border-foreground bg-primary-soft/40 ring-1 ring-foreground")}>
          <Way icon={<FileUp />} title="A drawing" text="CAD and PDF are read for you. A picture is laid under the sheet to draw over." />
        </button>
        <Link href={leadId ? `/planner?lead=${leadId}` : "/planner"} onClick={onClose} className={way}>
          <Way icon={<Shapes />} title="Only a plot" text="Give the size and the rooms. You get plans to choose from." />
        </Link>
        <button type="button" aria-pressed={mode === "draw"} onClick={() => setMode("draw")} className={cn(way, mode === "draw" && "border-foreground bg-primary-soft/40 ring-1 ring-foreground")}>
          <Way icon={<PencilRuler />} title="An idea" text="Draw it yourself on an empty sheet." />
        </button>
      </div>

      {mode === "drawing" && (
        <Dropzone
          accept={DRAWINGS}
          icon={file ? <FileCheck2 /> : undefined}
          title={file ? file.name : "Drop the drawing here or click to choose it"}
          description={file ? "Click to choose another one" : "DWG, DXF, PDF, PNG or JPG"}
          onFile={setFile}
          className="py-3"
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name of the project" htmlFor="np-name">
          <Input id="np-name" value={name} maxLength={120} onChange={(e) => setTyped(e.currentTarget.value)} placeholder="e.g. Sharma home" />
        </Field>
        <Field label="Client" htmlFor="np-client" optional>
          <Input id="np-client" value={client} maxLength={120} onChange={(e) => setClient(e.currentTarget.value)} placeholder="e.g. Mr. R. Sharma" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="State" htmlFor="np-state">
          <Combobox
            id="np-state"
            value={state}
            onChange={(v) => setPlace({ state: v, city: null })}
            items={states.map((s) => ({ value: s.code, label: s.name }))}
            placeholder={locations.isPending ? "Loading…" : "Choose"}
            searchPlaceholder="Search states…"
          />
        </Field>
        <Field label="City or town" htmlFor="np-city">
          <Combobox
            id="np-city"
            value={city}
            onChange={(v) => setPlace({ state, city: v })}
            items={cities.map((c) => ({ value: c.name, label: c.name, hint: c.district }))}
            placeholder={state ? "Choose" : "State first"}
            searchPlaceholder="Search or type a town…"
            allowCustom
            disabled={!state}
          />
        </Field>
        <Field label="Building" htmlFor="np-type">
          <Combobox
            id="np-type"
            value={subtype}
            onChange={setSubtype}
            items={types.map((t) => ({ value: t.value, label: t.label, group: groups.find((g) => g.value === t.category)?.label }))}
            placeholder={options.isPending ? "Loading…" : "Choose"}
            searchPlaceholder="Villa, apartment, office…"
          />
        </Field>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={!ready} loading={create.isPending}>
          {mode === "draw" ? "Open the studio" : file && isPicture(file) ? "Place the picture" : "Read the drawing"} {!create.isPending && <ArrowRight />}
        </Button>
      </DialogFooter>
    </form>
  );
}
