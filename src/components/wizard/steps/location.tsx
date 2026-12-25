"use client";
import * as React from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { Compass, Loader2, MapPin, Waves, Wind, Mountain, Layers, BrickWall } from "lucide-react";
import type { ProjectIntake } from "@/lib/types";
import { useLocations, useOptionLabel } from "@/hooks/queries";
import { Combobox, type ComboItem } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Callout } from "@/components/ui/callout";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select";
import { cn, humanize } from "@/lib/utils";
import { FieldGrid, Section, SelectField, TextField } from "../fields";
import { NumberInput } from "../number-input";
import { useServerIssue, useWizard } from "../context";

const SAND_UNIT: Record<string, string> = { m3: "m³", brass: "Brass (100 cft)", cft: "cft", tonne: "Tonne" };

export function LocationStep() {
  const { control, setValue } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const locations = useLocations();
  const state = useController({ control, name: "location.state_code" });
  const city = useController({ control, name: "location.city" });
  const stateIssue = useServerIssue("location.state_code");
  const cityIssue = useServerIssue("location.city");

  const states = React.useMemo(() => locations.data?.states ?? [], [locations.data]);
  const stateItems: ComboItem[] = React.useMemo(
    () =>
      [...states]
        .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "state" ? -1 : 1))
        .map((s) => ({
          value: s.code,
          label: s.name,
          hint: s.code,
          group: s.kind === "state" ? "States" : "Union territories",
        })),
    [states],
  );
  const selectedState = states.find((s) => s.code === state.field.value);
  const cityItems: ComboItem[] = React.useMemo(
    () =>
      (selectedState?.cities ?? [])
        .map((c) => ({ value: c.name, label: c.name, hint: c.district }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [selectedState],
  );

  return (
    <div className="space-y-8">
      <Section title="Site location" description="Climate, seismic and material context are derived from the city.">
        {locations.isError && (
          <Callout tone="danger" title="Couldn't load the list of states and cities">
            You can still save other sections. Retry by reloading the page.
          </Callout>
        )}
        <FieldGrid className="lg:grid-cols-2">
          <Field label="State / UT" htmlFor="intake-location-state_code" error={state.fieldState.error?.message ?? stateIssue.error} warning={stateIssue.warning}>
            {locations.isLoading ? (
              <Skeleton className="h-9 w-full" />
            ) : (
              <Combobox
                id="intake-location-state_code"
                value={state.field.value}
                items={stateItems}
                placeholder="Select state or UT"
                searchPlaceholder="Search states and UTs…"
                disabled={readOnly}
                invalid={!!stateIssue.error}
                onChange={(v) => {
                  if (v === state.field.value) return;
                  state.field.onChange(v);
                  setValue("location.city", null, { shouldDirty: true });
                  setValue("location.district", null, { shouldDirty: true });
                  setValue("location.seismic_zone", null, { shouldDirty: true });
                  setValue("location.wind_speed", null, { shouldDirty: true });
                  setValue("location.coastal", null, { shouldDirty: true });
                }}
              />
            )}
          </Field>
          <Field
            label="City / town"
            htmlFor="intake-location-city"
            error={city.fieldState.error?.message ?? cityIssue.error}
            warning={cityIssue.warning}
            hint={selectedState ? "Not listed? Type the town name to use it." : "Choose a state first."}
          >
            <Combobox
              id="intake-location-city"
              value={city.field.value}
              items={cityItems}
              placeholder={selectedState ? "Select city or town" : "—"}
              searchPlaceholder="Search or type a town…"
              disabled={!selectedState || readOnly}
              allowCustom
              customLabel={(q) => `Use “${q}” (other town)`}
              invalid={!!cityIssue.error}
              onChange={(v, item) => {
                city.field.onChange(v);
                setValue("location.district", item?.hint ?? null, { shouldDirty: true });
              }}
            />
          </Field>
        </FieldGrid>
        <SiteContextCard />
      </Section>

      <Section title="Site details">
        <FieldGrid>
          <TextField name="location.pincode" placeholder="e.g. 411001" inputMode="numeric" maxLength={6} optional />
          <TextField name="location.district" placeholder="District" optional />
          <SelectField name="location.site_setting" optionKey="site_setting" />
          <SelectField
            name="location.exposure"
            optionKey="exposure"
            allowNone
            noneLabel="Auto (from location)"
            hint="Drives concrete cover and minimum grades (IS 456 Table 3)."
          />
        </FieldGrid>
      </Section>
    </div>
  );
}

/** Derived site context with per-value overrides (null in payload = auto). */
function SiteContextCard() {
  const { site, siteExact, siteLoading } = useWizard();
  const labelOf = useOptionLabel();
  const { control } = useFormContext<ProjectIntake>();
  const [stateCode, city] = useWatch({ control, name: ["location.state_code", "location.city"] });

  if (!stateCode || !city) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed p-4 text-[13px] text-muted-foreground">
        <MapPin className="size-4" /> Pick a state and city to see the derived seismic zone, wind speed and material context.
      </div>
    );
  }
  if (siteLoading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border p-4 text-[13px] text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Resolving site context…
      </div>
    );
  }
  if (!site) {
    return (
      <Callout tone="warning" title="Site context unavailable">
        The location could not be resolved right now. Seismic zone, wind speed and coastal flags can still be set manually below.
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <OverrideRow name="location.seismic_zone" label="Seismic zone" derived={null} icon={<Mountain />} />
          <OverrideRow name="location.wind_speed" label="Wind speed" derived={null} unit="m/s" icon={<Wind />} />
          <OverrideRow name="location.coastal" label="Coastal" derived={null} icon={<Waves />} boolean />
        </div>
      </Callout>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-gradient-to-br from-info-soft/60 to-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <Compass className="size-4 text-info" />
          Derived for {site.city}, {site.state_name}
        </div>
        <div className="flex items-center gap-1.5">
          {siteExact === false && <Badge variant="warning">State-level defaults</Badge>}
          {!site.data_reviewed && <Badge variant="neutral">Unreviewed data</Badge>}
        </div>
      </div>
      <div className="grid gap-px bg-border sm:grid-cols-3">
        <OverrideRow name="location.seismic_zone" label="Seismic zone" derived={site.seismic_zone} format={(v) => `Zone ${toRoman(v)}`} icon={<Mountain />} />
        <OverrideRow name="location.wind_speed" label="Basic wind speed" derived={site.wind_speed} unit="m/s" format={(v) => `${v} m/s`} icon={<Wind />} />
        <OverrideRow name="location.coastal" label="Coastal site" derived={site.coastal} icon={<Waves />} boolean />
      </div>
      <div className="grid gap-4 border-t px-4 py-3 text-[13px] sm:grid-cols-2">
        <div className="flex items-start gap-2">
          <Layers className="mt-0.5 size-4 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Sand is sold by</p>
            <p className="font-medium">{SAND_UNIT[site.sand_unit] ?? site.sand_unit}</p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <BrickWall className="mt-0.5 size-4 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Common masonry here</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {site.common_masonry.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                site.common_masonry.map((m) => (
                  <Badge key={m} variant="outline">
                    {labelOf("masonry_unit", m)}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
      {siteExact === false && (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          “{city}” isn&apos;t in the reference list, so state-level values are used. Override them if you know the local data.
        </p>
      )}
    </div>
  );
}

function toRoman(n: number): string {
  return ["", "I", "II", "III", "IV", "V"][n] ?? String(n);
}

function OverrideRow({
  name,
  label,
  derived,
  unit,
  format,
  icon,
  boolean,
}: {
  name: "location.seismic_zone" | "location.wind_speed" | "location.coastal";
  label: string;
  derived: number | boolean | null;
  unit?: string;
  format?: (v: number) => string;
  icon: React.ReactNode;
  boolean?: boolean;
}) {
  const { control } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { field, fieldState } = useController({ control, name });
  const overridden = field.value !== null && field.value !== undefined;
  const id = `override-${name.replace(/\./g, "-")}`;
  const shown = (v: number | boolean | null): string => {
    if (v === null) return "—";
    if (typeof v === "boolean") return v ? "Yes" : "No";
    return format ? format(v) : String(v);
  };

  return (
    <div className="flex flex-col gap-2 bg-card/80 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
          {icon}
          {label}
        </span>
        <label htmlFor={id} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          Override
          <Switch
            id={id}
            checked={overridden}
            disabled={readOnly}
            onCheckedChange={(on) => {
              if (!on) field.onChange(null);
              else field.onChange(derived ?? (boolean ? false : name === "location.seismic_zone" ? 3 : 44));
            }}
            className="scale-90"
          />
        </label>
      </div>
      {!overridden ? (
        <p className="text-lg font-semibold tracking-tight">
          {shown(derived)}
          <span className="ml-2 align-middle text-[11px] font-normal text-muted-foreground">auto</span>
        </p>
      ) : boolean ? (
        <Select
          aria-label={label}
          value={field.value ? "yes" : "no"}
          onChange={(v) => field.onChange(v === "yes")}
          options={[
            { value: "yes", label: "Yes – coastal" },
            { value: "no", label: "No – inland" },
          ]}
          disabled={readOnly}
        />
      ) : name === "location.seismic_zone" ? (
        <Select
          aria-label={label}
          value={String(field.value)}
          onChange={(v) => field.onChange(v ? Number(v) : null)}
          options={[2, 3, 4, 5].map((z) => ({ value: String(z), label: `Zone ${toRoman(z)}` }))}
          disabled={readOnly}
        />
      ) : (
        <NumberInput
          aria-label={label}
          value={field.value as number | null}
          onChange={field.onChange}
          unit={unit}
          invalid={!!fieldState.error}
          disabled={readOnly}
        />
      )}
      {fieldState.error && <p className="text-xs text-danger">{fieldState.error.message}</p>}
      {overridden && derived !== null && (
        <p className={cn("text-[11px] text-muted-foreground")}>Derived value: {shown(derived)}</p>
      )}
      <span className="sr-only">{humanize(name)}</span>
    </div>
  );
}
