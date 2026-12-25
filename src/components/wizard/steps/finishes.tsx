"use client";
import * as React from "react";
import { useController, useFieldArray, useFormContext } from "react-hook-form";
import { Crown, Gem, Plus, Sparkles, Trash2, Wallet } from "lucide-react";
import type { ProjectIntake } from "@/lib/types";
import { optionList } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ChoiceCardsField, FieldGrid, NumberField, Section, SelectField, SwitchField, type ChoiceCardItem } from "../fields";
import { NumberInput } from "../number-input";
import { useServerIssue, useWizard } from "../context";

const PACKAGE_INFO: [RegExp, React.ReactNode, string][] = [
  [/econom|basic/, <Wallet key="e" />, "Ceramic tiles, OBD/emulsion paint, flush doors, aluminium windows."],
  [/standard/, <Sparkles key="s" />, "Vitrified tiles, premium emulsion, laminated doors, UPVC windows."],
  [/premium/, <Gem key="p" />, "Large-format vitrified / granite, designer paints, veneer doors."],
  [/luxury/, <Crown key="l" />, "Marble / engineered wood, imported fittings, solid wood doors."],
];

function packageCard(value: string, label: string): ChoiceCardItem {
  const hit = PACKAGE_INFO.find(([re]) => re.test(value));
  return { value, label, icon: hit?.[1] ?? <Sparkles />, description: hit?.[2] };
}

export function FinishesStep() {
  const { options } = useWizard();
  return (
    <div className="space-y-8">
      <Section title="Finish package" description="Sets defaults for every finish below; override only what differs.">
        <ChoiceCardsField
          name="finishes.package"
          label=""
          columns="sm:grid-cols-2 xl:grid-cols-4"
          items={optionList(options, "finish_package").map((o) => packageCard(o.value, o.label))}
        />
      </Section>

      <Section title="Flooring by room type" description="Leave as “Package default” unless a room type needs a different floor.">
        <FlooringTable />
      </Section>

      <Section title="Dado & skirting">
        <FieldGrid>
          <NumberField name="finishes.skirting_height" unit="mm" scale={1000} />
          <NumberField name="finishes.toilet_dado_height" unit="m" />
          <NumberField name="finishes.kitchen_dado_height" unit="m" hint="Above the platform." />
        </FieldGrid>
      </Section>

      <Section title="Paint, doors & windows">
        <FieldGrid>
          <SelectField name="finishes.interior_paint" optionKey="interior_paint" allowNone noneLabel="Package default" />
          <SelectField name="finishes.exterior_paint" optionKey="exterior_paint" allowNone noneLabel="Package default" />
          <SelectField name="finishes.door_frame" optionKey="door_frame" allowNone noneLabel="Package default" />
          <SelectField name="finishes.door_shutter" optionKey="door_shutter" allowNone noneLabel="Package default" />
          <SelectField name="finishes.window_material" optionKey="window_material" allowNone noneLabel="Package default" />
          <NumberField name="finishes.kitchen_platform_length" unit="m" hint="Per kitchen." />
        </FieldGrid>
        <SwitchField name="finishes.window_grills" description="MS safety grills on all windows." />
        <FalseCeilingField />
      </Section>

      <Section title="Openings" description="Default sizes used when a door or window on the plan has no tag.">
        <FieldGrid className="lg:grid-cols-5">
          <NumberField name="openings.door_height" unit="m" />
          <NumberField name="openings.window_height" unit="m" />
          <NumberField name="openings.window_sill" unit="m" />
          <NumberField name="openings.ventilator_height" unit="m" />
          <NumberField name="openings.ventilator_sill" unit="m" />
        </FieldGrid>
      </Section>

      <Section title="Door & window schedule" description="Tags here match the tags on plan openings (e.g. D1, W2).">
        <ScheduleTable />
      </Section>
    </div>
  );
}

function FlooringTable() {
  const { control } = useFormContext<ProjectIntake>();
  const { options, readOnly } = useWizard();
  const { field } = useController({ control, name: "finishes.flooring" });
  const rooms = optionList(options, "room_kind");
  const materials = optionList(options, "flooring_material");
  const value = field.value ?? {};
  const set = (room: string, mat: string | null) => {
    const next = { ...value };
    if (mat) next[room] = mat;
    else delete next[room];
    field.onChange(next);
  };
  if (rooms.length === 0) return <p className="text-[13px] text-muted-foreground">Room types are not available.</p>;
  const overridden = Object.keys(value).length;
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="max-h-[420px] overflow-y-auto">
        <Table>
          <THead>
            <tr>
              <TH>Room type</TH>
              <TH className="w-64">Flooring</TH>
            </tr>
          </THead>
          <TBody>
            {rooms.map((r) => (
              <TR key={r.value} className={cn(value[r.value] && "bg-primary-soft/30")}>
                <TD className="font-medium">{r.label}</TD>
                <TD>
                  <Select
                    aria-label={`Flooring for ${r.label}`}
                    value={value[r.value] ?? null}
                    onChange={(v) => set(r.value, v)}
                    options={materials}
                    allowNone
                    noneLabel="Package default"
                    disabled={readOnly}
                    className="h-8"
                  />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <span>{overridden === 0 ? "All rooms use the package default" : `${overridden} override${overridden > 1 ? "s" : ""}`}</span>
        {overridden > 0 && !readOnly && (
          <Button variant="link" size="xs" onClick={() => field.onChange({})}>
            Reset all
          </Button>
        )}
      </div>
    </div>
  );
}

function FalseCeilingField() {
  const { control } = useFormContext<ProjectIntake>();
  const { options, readOnly } = useWizard();
  const { field } = useController({ control, name: "finishes.false_ceiling_rooms" });
  const selected = new Set(field.value ?? []);
  const rooms = optionList(options, "room_kind");
  const toggle = (v: string) => {
    const next = new Set(selected);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    field.onChange([...next]);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-medium">False ceiling in</legend>
      <div className="flex flex-wrap gap-2">
        {rooms.length === 0 && <span className="text-[13px] text-muted-foreground">Room types are not available.</span>}
        {rooms.map((r) => {
          const on = selected.has(r.value);
          return (
            <button
              key={r.value}
              type="button"
              aria-pressed={on}
              disabled={readOnly}
              onClick={() => toggle(r.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50 hover:bg-accent",
              )}
            >
              {r.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{selected.size === 0 ? "No false ceiling." : `${selected.size} room type${selected.size > 1 ? "s" : ""} selected.`}</p>
    </fieldset>
  );
}

function ScheduleTable() {
  const { control, register, formState } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { fields, append, remove } = useFieldArray({ control, name: "openings.schedule" });
  const issue = useServerIssue("openings.schedule");
  const rowErrors = formState.errors.openings?.schedule;

  const nextTag = () => {
    const doors = fields.filter((f) => /^D/i.test(f.tag)).length;
    return `D${doors + 1}`;
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <THead>
            <tr>
              <TH className="w-28">Tag</TH>
              <TH>Width</TH>
              <TH>Height</TH>
              <TH>Sill</TH>
              <TH className="w-12">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {fields.length === 0 && (
              <tr>
                <TD colSpan={5} className="py-6 text-center text-[13px] text-muted-foreground">
                  No tagged openings yet. Plan openings will use the default sizes above.
                </TD>
              </tr>
            )}
            {fields.map((f, i) => {
              const err = rowErrors?.[i];
              return (
                <TR key={f.id}>
                  <TD>
                    <Input
                      aria-label={`Row ${i + 1} tag`}
                      {...register(`openings.schedule.${i}.tag` as const)}
                      disabled={readOnly}
                      className="h-8 font-mono uppercase"
                      aria-invalid={!!err?.tag || undefined}
                    />
                  </TD>
                  {(["width", "height", "sill"] as const).map((k) => (
                    <TD key={k}>
                      <ScheduleNumber index={i} k={k} invalid={!!err?.[k]} />
                    </TD>
                  ))}
                  <TD>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove ${f.tag || `row ${i + 1}`}`}
                      onClick={() => remove(i)}
                      disabled={readOnly}
                    >
                      <Trash2 />
                    </Button>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </div>
      {rowErrors && Array.isArray(rowErrors) && (
        <p className="text-xs font-medium text-danger">
          {rowErrors
            .flatMap((r) => (r ? Object.values(r).map((e) => (e && typeof e === "object" && "message" in e ? String(e.message) : "")) : []))
            .filter(Boolean)
            .slice(0, 2)
            .join(" · ")}
        </p>
      )}
      {(issue.error || issue.warning) && (
        <p className={cn("text-xs font-medium", issue.error ? "text-danger" : "text-warning-soft-foreground")}>{issue.error ?? issue.warning}</p>
      )}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => append({ tag: nextTag(), width: 0.9, height: 2.1, sill: 0 })}>
            <Plus /> Add door
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              append({ tag: `W${fields.filter((f) => /^W/i.test(f.tag)).length + 1}`, width: 1.2, height: 1.2, sill: 0.9 })
            }
          >
            <Plus /> Add window
          </Button>
        </div>
      )}
    </div>
  );
}

function ScheduleNumber({ index, k, invalid }: { index: number; k: "width" | "height" | "sill"; invalid: boolean }) {
  const { control } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { field } = useController({ control, name: `openings.schedule.${index}.${k}` });
  return (
    <NumberInput
      aria-label={`Row ${index + 1} ${k}`}
      value={field.value}
      onChange={(v) => field.onChange(v ?? Number.NaN)}
      onBlur={field.onBlur}
      unit="m"
      invalid={invalid}
      disabled={readOnly}
      className="[&_input]:h-8"
    />
  );
}
