"use client";
import * as React from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { Sparkles } from "lucide-react";
import { GRADE_ELEMENTS, type GradeElement, type ProjectIntake } from "@/lib/types";
import { optionList, useOptionLabel } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Callout } from "@/components/ui/callout";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FieldGrid, NumberField, Section, SelectField, SwitchField } from "../fields";
import { useServerIssue, useWizard } from "../context";
import { isAluminiumFormwork } from "./structure";

const GRADE_LABEL: Record<GradeElement, { label: string; hint: string }> = {
  pcc: { label: "PCC", hint: "Levelling course below footings" },
  footing: { label: "Footings", hint: "Isolated / combined / raft / pile caps" },
  column: { label: "Columns", hint: "Including RCC walls" },
  beam: { label: "Beams", hint: "Including plinth beams" },
  slab: { label: "Slabs", hint: "Floor and roof slabs" },
  lintel: { label: "Lintels & chajjas", hint: "Over openings" },
};

const WALLS = [
  { key: "external_masonry", label: "External walls", hint: "Typically 200–230 mm" },
  { key: "internal_masonry", label: "Internal walls", hint: "Typically 115–200 mm" },
  { key: "partition_masonry", label: "Partitions", hint: "Typically 75–115 mm" },
] as const;

const MORTAR = [3, 4, 5, 6, 8].map((n) => ({ value: String(n), label: `CM 1:${n}` }));

export function MaterialsStep() {
  const { control } = useFormContext<ProjectIntake>();
  const system = useWatch({ control, name: "structure.system" });
  const alu = isAluminiumFormwork(system);

  return (
    <div className="space-y-8">
      <Section title="Concrete & steel">
        <FieldGrid>
          <SelectField name="materials.concrete_supply" optionKey="concrete_supply" />
          <SelectField name="materials.cement_type" optionKey="cement_type" />
          <SelectField name="materials.steel_grade" optionKey="steel_grade" />
        </FieldGrid>
        <GradeTable />
      </Section>

      <Section title="Masonry" description="Unit per wall type. Suggestions come from what is commonly available at the site.">
        {alu && (
          <Callout tone="info">
            Aluminium formwork: external and internal walls are RCC. Masonry applies only where walls are drawn as partitions.
          </Callout>
        )}
        <div className="overflow-hidden rounded-xl border">
          {WALLS.map((w, i) => (
            <MasonryRow key={w.key} wall={w.key} label={w.label} hint={w.hint} muted={alu && w.key !== "partition_masonry"} first={i === 0} />
          ))}
        </div>
        <FieldGrid>
          <MortarField />
          <SelectField name="materials.sand_type" optionKey="sand_type" />
        </FieldGrid>
      </Section>

      <Section title="Plaster">
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <THead>
              <tr>
                <TH>Surface</TH>
                <TH>Thickness</TH>
                <TH>Mix (cement : sand)</TH>
              </tr>
            </THead>
            <TBody>
              {(
                [
                  ["Internal walls", "internal"],
                  ["External walls", "external"],
                  ["Ceilings", "ceiling"],
                ] as const
              ).map(([label, k]) => (
                <TR key={k}>
                  <TD className="font-medium">{label}</TD>
                  <TD className="w-44">
                    <NumberField name={`materials.plaster.${k}_mm`} label="" unit="mm" />
                  </TD>
                  <TD className="w-44">
                    <RatioField name={`materials.plaster.${k}_ratio`} label={`${label} plaster mix`} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
        <SwitchField name="materials.plaster.gypsum_internal" label="Gypsum plaster on internal walls" description="Replaces internal cement plaster with gypsum (POP) plaster." />
      </Section>

      <Section title="Protection">
        <FieldGrid>
          <SelectField name="materials.waterproofing" optionKey="waterproofing" />
        </FieldGrid>
        <SwitchField name="materials.anti_termite_treatment" description="Pre-construction soil treatment as per IS 6313." />
      </Section>
    </div>
  );
}

function GradeTable() {
  const { control } = useFormContext<ProjectIntake>();
  const { options, readOnly } = useWizard();
  const grades = optionList(options, "concrete_grade");
  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <THead>
          <tr>
            <TH>Element</TH>
            <TH className="hidden sm:table-cell">Covers</TH>
            <TH className="w-48">Concrete grade</TH>
          </tr>
        </THead>
        <TBody>
          {GRADE_ELEMENTS.map((el) => (
            <GradeRow key={el} el={el} control={control} grades={grades} readOnly={readOnly} />
          ))}
        </TBody>
      </Table>
    </div>
  );
}

function GradeRow({
  el,
  control,
  grades,
  readOnly,
}: {
  el: GradeElement;
  control: ReturnType<typeof useFormContext<ProjectIntake>>["control"];
  grades: { value: string; label: string }[];
  readOnly: boolean;
}) {
  const name = `materials.grades.${el}` as const;
  const { field } = useController({ control, name });
  const issue = useServerIssue(name);
  return (
    <TR>
      <TD className="font-medium">
        {GRADE_LABEL[el].label}
        {(issue.error || issue.warning) && (
          <p className={cn("mt-0.5 text-xs font-normal", issue.error ? "text-danger" : "text-warning-soft-foreground")}>
            {issue.error ?? issue.warning}
          </p>
        )}
      </TD>
      <TD className="hidden text-muted-foreground sm:table-cell">{GRADE_LABEL[el].hint}</TD>
      <TD>
        <Select
          aria-label={`${GRADE_LABEL[el].label} grade`}
          value={field.value}
          onChange={field.onChange}
          options={grades}
          allowNone
          noneLabel="Auto"
          disabled={readOnly}
          invalid={!!issue.error}
        />
      </TD>
    </TR>
  );
}

function parseSize(s: string): number[] | null {
  const parts = s
    .split(/[x×*\s,]+/i)
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n) && n > 0);
  return parts.length === 3 ? parts : null;
}

function MasonryRow({
  wall,
  label,
  hint,
  muted,
  first,
}: {
  wall: (typeof WALLS)[number]["key"];
  label: string;
  hint: string;
  muted?: boolean;
  first?: boolean;
}) {
  const { control } = useFormContext<ProjectIntake>();
  const { options, site, readOnly } = useWizard();
  const labelOf = useOptionLabel();
  const unit = useController({ control, name: `materials.${wall}.unit` });
  const size = useController({ control, name: `materials.${wall}.size_mm` });
  const issue = useServerIssue(`materials.${wall}.unit`);
  const [sizeText, setSizeText] = React.useState<string | null>(null);
  const sizeDisplay = sizeText ?? (size.field.value ? size.field.value.join(" × ") : "");
  const suggestions = (site?.common_masonry ?? []).filter((m) => m !== unit.field.value);

  return (
    <div className={cn("grid gap-3 p-4 md:grid-cols-[180px_1fr_200px] md:items-start", !first && "border-t", muted && "opacity-60")}>
      <div>
        <p className="text-[13px] font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="space-y-2">
        <Select
          aria-label={`${label} masonry unit`}
          value={unit.field.value}
          onChange={unit.field.onChange}
          options={optionList(options, "masonry_unit")}
          allowNone
          noneLabel="Auto (common locally)"
          disabled={readOnly}
          invalid={!!issue.error}
        />
        {(issue.error || issue.warning) && (
          <p className={cn("text-xs font-medium", issue.error ? "text-danger" : "text-warning-soft-foreground")}>{issue.error ?? issue.warning}</p>
        )}
        {suggestions.length > 0 && !readOnly && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Sparkles className="size-3" /> Common here:
            </span>
            {suggestions.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => unit.field.onChange(m)}
                className="rounded-full border bg-card px-2 py-0.5 text-[11px] font-medium transition hover:border-primary hover:bg-primary-soft hover:text-primary-soft-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {labelOf("masonry_unit", m)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-1">
        <Input
          aria-label={`${label} unit size in mm`}
          placeholder="Size L × W × H mm"
          value={sizeDisplay}
          disabled={readOnly}
          onFocus={() => setSizeText(sizeDisplay)}
          onChange={(e) => {
            setSizeText(e.target.value);
            size.field.onChange(e.target.value.trim() === "" ? null : parseSize(e.target.value));
          }}
          onBlur={() => setSizeText(null)}
          className="tabular"
        />
        <p className="text-[11px] text-muted-foreground">Optional · blank = standard size</p>
      </div>
    </div>
  );
}

function MortarField() {
  const { control } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { field, fieldState } = useController({ control, name: "materials.mortar_ratio" });
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="intake-materials-mortar_ratio" className="text-[13px] font-medium">
        Masonry mortar
      </label>
      <Select
        id="intake-materials-mortar_ratio"
        value={String(field.value)}
        onChange={(v) => field.onChange(v ? Number(v) : 6)}
        options={MORTAR}
        disabled={readOnly}
        invalid={!!fieldState.error}
      />
    </div>
  );
}

function RatioField({ name, label }: { name: `materials.plaster.${"internal" | "external" | "ceiling"}_ratio`; label: string }) {
  const { control } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { field } = useController({ control, name });
  return (
    <Select
      aria-label={label}
      value={String(field.value)}
      onChange={(v) => field.onChange(v ? Number(v) : 4)}
      options={MORTAR}
      disabled={readOnly}
    />
  );
}
