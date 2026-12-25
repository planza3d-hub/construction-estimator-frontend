"use client";
import * as React from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Boxes, Columns3, Construction, Grid3x3, BrickWall, Factory } from "lucide-react";
import type { ProjectIntake } from "@/lib/types";
import { optionList } from "@/hooks/queries";
import { Callout } from "@/components/ui/callout";
import { ChoiceCardsField, FieldGrid, NumberField, Section, SelectField, SwitchField, type ChoiceCardItem } from "../fields";
import { useWizard } from "../context";

export function isAluminiumFormwork(system: string | null | undefined): boolean {
  return !!system && /alumin|mivan|monolithic|tunnel/.test(system);
}

const SYSTEM_INFO: [RegExp, React.ReactNode, string][] = [
  [/alumin|mivan|monolithic/, <Construction key="a" />, "Walls and slabs cast together in RCC using aluminium formwork. Walls are concrete, not bricks."],
  [/load_bearing|loadbearing/, <BrickWall key="l" />, "Masonry walls carry the floors. Suited to low-rise buildings."],
  [/steel|peb/, <Factory key="s" />, "Steel frame / pre-engineered members with infill walls."],
  [/flat_slab/, <Grid3x3 key="f" />, "Slabs sit directly on columns without beams."],
  [/precast/, <Boxes key="p" />, "Factory-made members assembled on site."],
  [/rcc|frame/, <Columns3 key="r" />, "RCC columns and beams carry the load; walls are infill masonry."],
];

function systemCard(value: string, label: string): ChoiceCardItem {
  const hit = SYSTEM_INFO.find(([re]) => re.test(value));
  return { value, label, icon: hit?.[1] ?? <Columns3 />, description: hit?.[2] };
}

export function StructureStep() {
  const { control } = useFormContext<ProjectIntake>();
  const { options } = useWizard();
  const [system, foundation, soilReport] = useWatch({
    control,
    name: ["structure.system", "structure.foundation", "structure.soil_report_available"],
  });
  const alu = isAluminiumFormwork(system);
  const pile = !!foundation && /pile/.test(foundation);
  const raft = !!foundation && /raft|mat/.test(foundation);

  return (
    <div className="space-y-8">
      <Section title="Structural system">
        <ChoiceCardsField
          name="structure.system"
          label=""
          columns="sm:grid-cols-2 xl:grid-cols-3"
          items={optionList(options, "structural_system").map((o) => systemCard(o.value, o.label))}
        />
        {alu && (
          <Callout tone="info" title="Aluminium formwork means RCC walls, not bricks">
            With aluminium (Mivan-type) formwork, all walls and slabs are cast monolithically in concrete. The estimate replaces
            brick/block masonry and most plaster with RCC walls of the thickness below; only partitions you mark as masonry stay as
            blockwork.
          </Callout>
        )}
        {alu && (
          <FieldGrid>
            <NumberField name="structure.rcc_wall_thickness" unit="mm" scale={1000} hint="Typically 150–200 mm." />
          </FieldGrid>
        )}
      </Section>

      <Section title="Soil & foundation">
        <FieldGrid>
          <SelectField name="structure.soil" optionKey="soil_type" />
          <SelectField name="structure.foundation" optionKey="foundation_type" />
          <NumberField name="structure.foundation_depth" unit="m" hint="Below ground level." />
        </FieldGrid>
        <div className="grid gap-3 lg:grid-cols-2">
          <SwitchField name="structure.soil_report_available" description="A geotechnical investigation report is available." />
          <SwitchField name="structure.structural_drawings_available" description="Member sizes below come from approved structural drawings." />
        </div>
        {soilReport && (
          <FieldGrid>
            <NumberField name="structure.safe_bearing_capacity" unit="kN/m²" nullable placeholder="From soil report" />
          </FieldGrid>
        )}
        {pile && (
          <div className="rounded-xl border bg-muted/30 p-4">
            <p className="mb-3 text-[13px] font-medium">Pile foundation</p>
            <FieldGrid>
              <NumberField name="structure.pile_diameter" unit="mm" scale={1000} />
              <NumberField name="structure.pile_depth" unit="m" />
              <NumberField name="structure.piles_per_column" integer />
            </FieldGrid>
          </div>
        )}
        {raft && (
          <div className="rounded-xl border bg-muted/30 p-4">
            <p className="mb-3 text-[13px] font-medium">Raft foundation</p>
            <FieldGrid>
              <NumberField name="structure.raft_thickness" unit="mm" scale={1000} />
            </FieldGrid>
          </div>
        )}
      </Section>

      <Section title="Member sizes" description="Entered in millimetres. Leave typical values if structural drawings aren't available yet.">
        <FieldGrid className="lg:grid-cols-4">
          <NumberField name="structure.slab_thickness" unit="mm" scale={1000} />
          <NumberField name="structure.beam_depth" unit="mm" scale={1000} />
          <NumberField name="structure.beam_width" unit="mm" scale={1000} nullable placeholder="= wall" hint="Blank = wall thickness." />
          <NumberField name="structure.column_width" unit="mm" scale={1000} />
          <NumberField name="structure.column_depth" unit="mm" scale={1000} />
          <NumberField name="structure.plinth_beam_width" unit="mm" scale={1000} />
          <NumberField name="structure.plinth_beam_depth" unit="mm" scale={1000} />
          <NumberField name="structure.lintel_depth" unit="mm" scale={1000} />
          <NumberField name="structure.lintel_bearing" unit="mm" scale={1000} />
        </FieldGrid>
        <SunshadeFields />
      </Section>
    </div>
  );
}

function SunshadeFields() {
  const { control } = useFormContext<ProjectIntake>();
  const on = useWatch({ control, name: "structure.provide_sunshades" });
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <SwitchField name="structure.provide_sunshades" description="RCC chajjas over windows." />
      {on && <NumberField name="structure.sunshade_projection" unit="mm" scale={1000} />}
    </div>
  );
}
