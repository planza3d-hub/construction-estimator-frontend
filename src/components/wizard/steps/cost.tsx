"use client";
import * as React from "react";
import { useFormContext, useWatch } from "react-hook-form";
import type { ProjectIntake } from "@/lib/types";
import { FieldGrid, NumberField, Section, SelectField, SwitchField, TextField } from "../fields";

export function CostStep() {
  const { control } = useFormContext<ProjectIntake>();
  const includeLabour = useWatch({ control, name: "cost.include_labour" });
  return (
    <div className="space-y-8">
      <Section title="Rates">
        <FieldGrid>
          <SelectField name="cost.rate_source" optionKey="rate_source" />
          <TextField name="cost.rate_date" type="date" optional hint="Blank = rates effective today." />
        </FieldGrid>
      </Section>
      <Section title="Escalation" description="Projects today's rates to the middle of the construction period.">
        <FieldGrid>
          <NumberField name="cost.escalation_pct_per_year" unit="%/yr" />
          <NumberField name="cost.months_to_construction_midpoint" unit="months" integer />
        </FieldGrid>
      </Section>
      <Section title="Labour" description="Man-days from the norms book × trade day rates from the rate master.">
        <div className="grid gap-3 lg:grid-cols-2">
          <SwitchField
            name="cost.include_labour"
            description="Add labour for each BOQ item. Formwork, excavation and other works rates already include it."
          />
        </div>
        {includeLabour !== false && (
          <FieldGrid>
            <NumberField
              name="cost.labour_overhead_pct"
              unit="%"
              hint="Leave 0 when day rates are contractor all-in rates; ~10–15% over bare wages."
            />
          </FieldGrid>
        )}
      </Section>
      <Section title="Taxes & allowances">
        <div className="grid gap-3 lg:grid-cols-2">
          <SwitchField name="cost.include_gst" description="Add GST on materials at their HSN rates." />
          <SwitchField name="cost.include_transport" description="Add transport/cartage to site." />
        </div>
        <FieldGrid>
          <NumberField name="cost.contingency_pct" unit="%" hint="Typically 3–5% at concept stage." />
        </FieldGrid>
      </Section>
    </div>
  );
}
