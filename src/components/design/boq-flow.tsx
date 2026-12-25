"use client";
// Design → BOQ in one step. If the project already has requirements we only
// sync the storey count from the design; otherwise we ask three questions
// (state, city, building type) and fill everything else with recommended
// defaults. Then the estimate is generated and opened.
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calculator, Sparkles } from "lucide-react";
import type { FloorPlan, Project, ProjectIntake } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { normalizeIntake } from "@/lib/intake";
import { qk } from "@/lib/query-keys";
import { useGenerateEstimate, useIntakeOptions, useLocations } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Storeys above ground: the drawn floors less the basements in the requirements. */
export function floorsAboveGround(plans: FloorPlan[], basements: number | null | undefined): number {
  return Math.max(1, storeyCount(plans) - Math.max(0, basements ?? 0));
}

export function storeyCount(plans: FloorPlan[]): number {
  return Math.max(1, plans.reduce((s, p) => s + Math.max(1, p.levels || 1), 0));
}

function hasRequirements(p: Project | undefined): p is Project & { intake: ProjectIntake } {
  return !!p?.intake?.location?.state_code && !!p.intake.location.city && !!p.intake.property?.subtype;
}

export function useBoqFlow(projectId: string, project: Project | undefined, plans: FloorPlan[], flush: () => Promise<void>) {
  const router = useRouter();
  const qc = useQueryClient();
  const generate = useGenerateEstimate(projectId);
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const run = async (intake: ProjectIntake) => {
    setBusy(true);
    try {
      await flush();
      const synced = { ...intake, building: { ...intake.building, floors_above_ground: floorsAboveGround(plans, intake.building.basements) } };
      const res = await api.projects.saveIntake(projectId, synced);
      qc.setQueryData(qk.projects.detail(projectId), res.project);
      const est = await generate.mutateAsync(`Design ${new Date().toLocaleDateString("en-IN")}`);
      toast.success(`BOQ ready – revision ${est.revision}`, { description: "Opening the bill of quantities." });
      router.push(`/projects/${projectId}/estimate`);
    } catch (e) {
      toast.error("Couldn't calculate the BOQ", { description: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    if (plans.every((p) => p.walls.length === 0)) {
      toast.info("Draw the walls first", { description: "The BOQ is measured from walls, doors, windows and rooms." });
      return;
    }
    if (hasRequirements(project)) void run(project.intake);
    else setAsking(true);
  };

  const dialog = <QuickSetupDialog open={asking} onOpenChange={setAsking} busy={busy} storeys={storeyCount(plans)} onSubmit={(i) => run(i).then(() => setAsking(false))} />;
  return { start, run, busy: busy || generate.isPending, dialog };
}

function QuickSetupDialog({
  open,
  onOpenChange,
  busy,
  storeys,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  busy: boolean;
  storeys: number;
  onSubmit: (intake: ProjectIntake) => Promise<void>;
}) {
  const locations = useLocations();
  const options = useIntakeOptions();
  const [state, setState] = React.useState<string | null>(null);
  const [city, setCity] = React.useState<string | null>(null);
  const [subtype, setSubtype] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const states = locations.data?.states ?? [];
  const cities = states.find((s) => s.code === state)?.cities ?? [];
  const subtypes = options.data?.property_subtype ?? [];
  const categories = options.data?.property_category ?? [];

  const submit = async () => {
    if (!state || !city || !subtype) return;
    setLoading(true);
    try {
      const defaults = normalizeIntake(await api.reference.defaults(subtype));
      const s = subtypes.find((x) => x.value === subtype);
      const c = cities.find((x) => x.name === city);
      defaults.location = { ...defaults.location, state_code: state, city, district: c?.district ?? defaults.location.district };
      defaults.property = { ...defaults.property, subtype, category: s?.category ?? defaults.property.category };
      await onSubmit(defaults);
    } catch (e) {
      toast.error("Couldn't load recommended defaults", { description: errorMessage(e) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calculator className="size-5 text-primary" /> Calculate the BOQ
          </DialogTitle>
          <DialogDescription>
            Three quick answers set local rates, sand units and code requirements. Everything else – structure, materials and finishes – starts from recommended
            defaults that you can fine-tune later under Requirements.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="State" htmlFor="qs-state">
              <Combobox
                id="qs-state"
                value={state}
                onChange={(v) => {
                  setState(v);
                  setCity(null);
                }}
                items={states.map((s) => ({ value: s.code, label: s.name }))}
                placeholder={locations.isPending ? "Loading…" : "Select state"}
                searchPlaceholder="Search states…"
              />
            </Field>
            <Field label="City / town" htmlFor="qs-city">
              <Combobox
                id="qs-city"
                value={city}
                onChange={setCity}
                items={cities.map((c) => ({ value: c.name, label: c.name, hint: c.district }))}
                placeholder={state ? "Select city" : "Pick a state first"}
                searchPlaceholder="Search cities…"
                allowCustom
                disabled={!state}
              />
            </Field>
          </div>
          <Field label="What is being built?" htmlFor="qs-type">
            <Combobox
              id="qs-type"
              value={subtype}
              onChange={setSubtype}
              items={subtypes.map((s) => ({ value: s.value, label: s.label, group: categories.find((c) => c.value === s.category)?.label }))}
              placeholder={options.isPending ? "Loading…" : "Select building type"}
              searchPlaceholder="Search: villa, apartment, office…"
            />
          </Field>
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            From your design: <b>{storeys}</b> {storeys === 1 ? "storey" : "storeys"}, with walls, doors, windows and rooms measured automatically.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!state || !city || !subtype} loading={loading || busy}>
            {!(loading || busy) && <Sparkles />} Calculate BOQ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
