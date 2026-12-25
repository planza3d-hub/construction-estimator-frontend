"use client";
import * as React from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Pencil } from "lucide-react";
import type { Issue, OptionKey, ProjectIntake } from "@/lib/types";
import { GRADE_ELEMENTS } from "@/lib/types";
import { useOptionLabel } from "@/hooks/queries";
import { formatArea, formatIndian } from "@/lib/format";
import { fieldLabel, mToMm, stepForField, WIZARD_STEPS } from "@/lib/intake";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IssueList } from "@/components/common/issue-list";
import { useWizard } from "../context";
import { isAluminiumFormwork } from "./structure";

type Row = [string, React.ReactNode];

export function ReviewStep({ issues }: { issues: Issue[] }) {
  const { control } = useFormContext<ProjectIntake>();
  const v = useWatch({ control }) as ProjectIntake;
  const label = useOptionLabel();
  const { goToStep } = useWizard();
  const L = (k: OptionKey | "property_subtype", val: string | null | undefined, auto = "Auto") => (val ? label(k, val) : auto);
  const yes = (b: boolean | null | undefined) => (b ? "Yes" : "No");
  const mm = (m: number | null | undefined) => (m === null || m === undefined ? "—" : `${mToMm(m)} mm`);
  const m = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? "—" : `${x} m`);
  const services = Object.entries(v.services ?? {})
    .filter(([, on]) => on)
    .map(([k]) => k.replace(/_/g, " "));

  const sections: { step: number; rows: Row[] }[] = [
    {
      step: 0,
      rows: [
        ["Location", [v.location?.city, v.location?.state_code].filter(Boolean).join(", ") || "—"],
        ["PIN code", v.location?.pincode || "—"],
        ["Site setting", L("site_setting", v.location?.site_setting, "—")],
        ["Exposure", L("exposure", v.location?.exposure)],
        ["Seismic zone", v.location?.seismic_zone ?? "Auto"],
        ["Wind speed", v.location?.wind_speed ? `${v.location.wind_speed} m/s` : "Auto"],
      ],
    },
    {
      step: 1,
      rows: [
        ["Type", L("property_subtype", v.property?.subtype, "—")],
        ["Units", v.property?.units ?? "—"],
      ],
    },
    {
      step: 2,
      rows: [
        ["Floors", `${v.building?.floors_above_ground ?? "—"} above ground · ${v.building?.basements ?? 0} basement(s)`],
        ["Stilt parking", yes(v.building?.stilt_parking)],
        ["Floor heights", `G ${m(v.building?.ground_floor_height)} · typical ${m(v.building?.typical_floor_height)}`],
        ["Lifts", v.building?.lifts ?? 0],
        ["Declared BUA", v.building?.declared_built_up_area ? formatArea(v.building.declared_built_up_area) : "—"],
      ],
    },
    {
      step: 3,
      rows: [
        ["System", L("structural_system", v.structure?.system, "—")],
        ...(isAluminiumFormwork(v.structure?.system) ? ([["RCC walls", mm(v.structure?.rcc_wall_thickness)]] as Row[]) : []),
        ["Soil / foundation", `${L("soil_type", v.structure?.soil, "—")} · ${L("foundation_type", v.structure?.foundation, "—")}`],
        ["Slab / beam", `${mm(v.structure?.slab_thickness)} · ${mm(v.structure?.beam_depth)} deep`],
        ["Columns", `${mToMm(v.structure?.column_width)} × ${mToMm(v.structure?.column_depth)} mm`],
      ],
    },
    {
      step: 4,
      rows: [
        ["Concrete", `${L("concrete_supply", v.materials?.concrete_supply, "—")} · ${L("cement_type", v.materials?.cement_type, "—")}`],
        ["Grades", GRADE_ELEMENTS.map((g) => `${g} ${L("concrete_grade", v.materials?.grades?.[g])}`).join(", ")],
        ["Steel", L("steel_grade", v.materials?.steel_grade, "—")],
        ["Masonry (ext / int)", `${L("masonry_unit", v.materials?.external_masonry?.unit)} / ${L("masonry_unit", v.materials?.internal_masonry?.unit)}`],
        ["Mortar / sand", `CM 1:${v.materials?.mortar_ratio} · ${L("sand_type", v.materials?.sand_type, "—")}`],
        ["Waterproofing", L("waterproofing", v.materials?.waterproofing, "—")],
      ],
    },
    {
      step: 5,
      rows: [
        ["Package", L("finish_package", v.finishes?.package, "—")],
        ["Flooring overrides", Object.keys(v.finishes?.flooring ?? {}).length || "None"],
        ["False ceiling", (v.finishes?.false_ceiling_rooms ?? []).map((r) => label("room_kind", r)).join(", ") || "None"],
        ["Schedule", `${v.openings?.schedule?.length ?? 0} tagged openings`],
      ],
    },
    { step: 6, rows: [["Included", services.length ? services.join(", ") : "None"]] },
    {
      step: 7,
      rows: [
        ["Rate source", L("rate_source", v.cost?.rate_source, "—")],
        ["Rate date", v.cost?.rate_date || "Today"],
        ["Escalation", `${formatIndian(v.cost?.escalation_pct_per_year ?? 0, 1)}%/yr over ${v.cost?.months_to_construction_midpoint ?? 0} months`],
        [
          "Labour",
          v.cost?.include_labour === false
            ? "Excluded"
            : `Included${v.cost?.labour_overhead_pct ? ` + ${v.cost.labour_overhead_pct}% contractor margin` : ""}`,
        ],
        ["GST / transport", `${yes(v.cost?.include_gst)} / ${yes(v.cost?.include_transport)}`],
        ["Contingency", `${v.cost?.contingency_pct ?? 0}%`],
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {issues.length > 0 && (
        <Card className="p-4">
          <p className="mb-2 text-sm font-semibold">Checks from the server</p>
          <IssueList
            issues={issues}
            fieldLabel={fieldLabel}
            onSelect={(i) => {
              const s = stepForField(i.field);
              if (s >= 0) goToStep(s);
            }}
          />
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map(({ step, rows }) => (
          <Card key={step} className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">
                <span className="mr-2 text-muted-foreground tabular">{step + 1}</span>
                {WIZARD_STEPS[step].title}
              </p>
              <Button variant="ghost" size="xs" onClick={() => goToStep(step)} aria-label={`Edit ${WIZARD_STEPS[step].title}`}>
                <Pencil /> Edit
              </Button>
            </div>
            <dl className="divide-y text-[13px]">
              {rows.map(([k, val]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="shrink-0 text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 text-right font-medium">{val}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}
