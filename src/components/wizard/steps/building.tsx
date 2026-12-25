"use client";
import * as React from "react";
import { useFormContext, useWatch } from "react-hook-form";
import type { ProjectIntake } from "@/lib/types";
import { formatIndian, m2ToSqft, SQFT_PER_M2 } from "@/lib/format";
import { Segmented } from "@/components/ui/segmented";
import { FieldGrid, NumberField, Section, SwitchField } from "../fields";

export function BuildingStep() {
  const { control } = useFormContext<ProjectIntake>();
  const b = useWatch({ control, name: "building" });
  const [areaUnit, setAreaUnit] = React.useState<"m2" | "sqft">("m2");

  const floors = Number.isFinite(b.floors_above_ground) ? b.floors_above_ground : 0;
  const basements = Number.isFinite(b.basements) ? b.basements : 0;
  const height =
    (Number(b.plinth_height) || 0) +
    (Number(b.ground_floor_height) || 0) +
    Math.max(0, floors - 1) * (Number(b.typical_floor_height) || 0);
  const bua = b.declared_built_up_area;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[1fr_220px]">
      <div className="space-y-8">
        <Section title="Storeys">
          <FieldGrid>
            <NumberField name="building.floors_above_ground" integer hint="Including ground floor / stilt." />
            <NumberField name="building.basements" integer />
            <NumberField name="building.lifts" integer />
          </FieldGrid>
          <SwitchField name="building.stilt_parking" description="Ground floor is open stilt parking (no infill walls or finishes)." />
        </Section>

        <Section title="Heights" description="Floor-to-floor heights in metres.">
          <FieldGrid>
            <NumberField name="building.ground_floor_height" unit="m" />
            <NumberField name="building.typical_floor_height" unit="m" />
            {basements > 0 && <NumberField name="building.basement_height" unit="m" />}
            <NumberField name="building.plinth_height" unit="m" hint="Above finished ground level." />
            <NumberField name="building.parapet_height" unit="m" />
          </FieldGrid>
        </Section>

        <Section
          title="Declared built-up area"
          description="Optional. Used as a cross-check against the area measured from plans."
          aside={
            <Segmented
              aria-label="Area unit"
              value={areaUnit}
              onChange={setAreaUnit}
              options={[
                { value: "m2", label: "m²" },
                { value: "sqft", label: "sqft" },
              ]}
            />
          }
        >
          <FieldGrid>
            <NumberField
              key={areaUnit}
              name="building.declared_built_up_area"
              label={`Total built-up area (${areaUnit === "m2" ? "m²" : "sqft"})`}
              unit={areaUnit === "m2" ? "m²" : "sqft"}
              scale={areaUnit === "m2" ? 1 : SQFT_PER_M2}
              nullable
              optional
              placeholder="e.g. 1250"
              hint={
                bua
                  ? areaUnit === "m2"
                    ? `≈ ${formatIndian(m2ToSqft(bua), 0)} sqft`
                    : `≈ ${formatIndian(bua, 1)} m² (sent to the server in m²)`
                  : "All floors combined. 1 m² = 10.7639 sqft."
              }
            />
          </FieldGrid>
        </Section>
      </div>

      <BuildingDiagram floors={floors} basements={basements} stilt={b.stilt_parking} height={height} />
    </div>
  );
}

/** Small schematic section of the building – a quick sanity check of the inputs. */
function BuildingDiagram({ floors, basements, stilt, height }: { floors: number; basements: number; stilt: boolean; height: number }) {
  const shownFloors = Math.min(Math.max(floors, 0), 14);
  const shownBase = Math.min(Math.max(basements, 0), 3);
  return (
    <aside className="hidden xl:block" aria-label="Building section preview">
      <div className="sticky top-24 rounded-xl border bg-card p-4">
        <p className="text-xs font-medium text-muted-foreground">Section preview</p>
        <div className="mt-4 flex flex-col items-center">
          <div className="h-2 w-28 rounded-t-sm border-x-2 border-t-2 border-muted-foreground/40" aria-hidden />
          {Array.from({ length: shownFloors }).map((_, i) => {
            const idx = shownFloors - 1 - i;
            const isStilt = stilt && idx === 0;
            return (
              <div
                key={i}
                className={
                  "flex h-5 w-32 items-center justify-center border-x-2 border-t border-foreground/50 text-[9px] text-muted-foreground " +
                  (isStilt ? "bg-[repeating-linear-gradient(90deg,transparent_0_10px,var(--border)_10px_12px)]" : "bg-primary-soft/60")
                }
              >
                {idx === 0 ? (isStilt ? "Stilt" : "G") : idx}
              </div>
            );
          })}
          {floors > shownFloors && <p className="py-1 text-[10px] text-muted-foreground">+{floors - shownFloors} more</p>}
          <div className="h-0.5 w-44 bg-foreground/70" aria-hidden />
          {Array.from({ length: shownBase }).map((_, i) => (
            <div key={i} className="flex h-5 w-32 items-center justify-center border-x-2 border-b border-foreground/40 bg-muted text-[9px] text-muted-foreground">
              B{i + 1}
            </div>
          ))}
        </div>
        <dl className="mt-4 space-y-1 text-xs">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Storeys</dt>
            <dd className="tabular font-medium">{floors + basements}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Height above GL</dt>
            <dd className="tabular font-medium">≈ {height.toFixed(1)} m</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
