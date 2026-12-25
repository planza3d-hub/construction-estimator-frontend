"use client";
import * as React from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Building,
  Building2,
  Briefcase,
  Factory,
  Home,
  Hospital,
  Hotel,
  House,
  Landmark,
  Rows3,
  School,
  Store,
  Warehouse,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { ProjectIntake, SubtypeOption } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { normalizeIntake } from "@/lib/intake";
import { humanize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { ChoiceCards, FieldGrid, NumberField, Section } from "../fields";
import { useServerIssue, useWizard } from "../context";

const ICONS: [RegExp, LucideIcon][] = [
  [/villa|bungalow|independent/, House],
  [/row|town/, Rows3],
  [/high_rise|tower/, Building2],
  [/apartment|flat|residential|mid_rise|low_rise/, Building],
  [/hospital|clinic|health/, Hospital],
  [/school|college|education|institut/, School],
  [/hotel|resort|hospitality/, Hotel],
  [/warehouse|storage|logistic/, Warehouse],
  [/factory|industrial|plant/, Factory],
  [/retail|shop|mall|showroom/, Store],
  [/office|commercial|it_park/, Briefcase],
  [/public|government|civic|community/, Landmark],
  [/house|home/, Home],
];

export function subtypeIcon(value: string): LucideIcon {
  for (const [re, Icon] of ICONS) if (re.test(value)) return Icon;
  return Building;
}

export function PropertyStep() {
  const { control, setValue, getValues, reset } = useFormContext<ProjectIntake>();
  const { options, readOnly } = useWizard();
  const qc = useQueryClient();
  const subtype = useWatch({ control, name: "property.subtype" });
  const subtypeIssue = useServerIssue("property.subtype");
  const [confirm, setConfirm] = React.useState(false);
  const [applying, setApplying] = React.useState(false);

  const categories = React.useMemo(() => options?.property_category ?? [], [options]);
  const subtypes: SubtypeOption[] = React.useMemo(() => options?.property_subtype ?? [], [options]);
  const grouped = React.useMemo(() => {
    const map = new Map<string, SubtypeOption[]>();
    for (const s of subtypes) {
      if (!map.has(s.category)) map.set(s.category, []);
      map.get(s.category)!.push(s);
    }
    const order = categories.map((c) => c.value);
    return [...map.entries()].sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [subtypes, categories]);

  const choose = (value: string) => {
    const s = subtypes.find((x) => x.value === value);
    setValue("property.subtype", value, { shouldDirty: true, shouldValidate: true });
    if (s) setValue("property.category", s.category, { shouldDirty: true });
  };

  const applyDefaults = async () => {
    if (!subtype) return;
    setApplying(true);
    try {
      const defaults = await qc.fetchQuery({
        queryKey: qk.defaults(subtype),
        queryFn: () => api.reference.defaults(subtype),
        staleTime: 60 * 60 * 1000,
      });
      const current = getValues();
      const merged = normalizeIntake(defaults);
      merged.location = current.location;
      merged.property = { ...merged.property, subtype, category: merged.property.category ?? current.property.category, units: current.property.units ?? merged.property.units };
      reset(merged, { keepDefaultValues: true });
      toast.success("Recommended defaults applied", { description: "Review each step and adjust where needed." });
      setConfirm(false);
    } catch (e) {
      toast.error("Couldn't load defaults", { description: errorMessage(e) });
    } finally {
      setApplying(false);
    }
  };

  const selectedLabel = subtypes.find((s) => s.value === subtype)?.label;

  return (
    <div className="space-y-8">
      <Section title="What are you building?" description="Pick the closest type – it sets realistic structure, finish and services defaults.">
        <Field error={subtypeIssue.error} warning={subtypeIssue.warning}>
          {!options ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : grouped.length === 0 ? (
            <Callout tone="warning">No property types were returned by the server.</Callout>
          ) : (
            <div className="space-y-6">
              {grouped.map(([cat, list]) => (
                <div key={cat} className="space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {categories.find((c) => c.value === cat)?.label ?? humanize(cat)}
                  </p>
                  <ChoiceCards
                    ariaLabel={categories.find((c) => c.value === cat)?.label ?? humanize(cat)}
                    value={subtype}
                    onChange={choose}
                    disabled={readOnly}
                    columns="sm:grid-cols-2 xl:grid-cols-3"
                    items={list.map((s) => {
                      const Icon = subtypeIcon(s.value);
                      return { value: s.value, label: s.label, icon: <Icon /> };
                    })}
                  />
                </div>
              ))}
            </div>
          )}
        </Field>
        {subtype && !readOnly && (
          <Callout
            tone="info"
            icon={<Wand2 />}
            title={`Start from recommended defaults for “${selectedLabel ?? humanize(subtype)}”`}
            action={
              <Button size="sm" variant="outline" onClick={() => setConfirm(true)} loading={applying}>
                Apply defaults
              </Button>
            }
          >
            Fills building, structure, materials, finishes and services with typical values. Your location is kept.
          </Callout>
        )}
      </Section>

      <Section title="Size">
        <FieldGrid>
          <NumberField name="property.units" nullable integer optional hint="Flats / units / keys, if applicable." placeholder="e.g. 20" />
        </FieldGrid>
      </Section>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Apply recommended defaults?"
        description="This overwrites the values in building, structure, materials, finishes, openings, services and cost settings. Location is kept."
        confirmLabel="Apply defaults"
        loading={applying}
        onConfirm={applyDefaults}
      />
    </div>
  );
}
