"use client";
import * as React from "react";
import { useController, useFormContext } from "react-hook-form";
import { Check, Droplets, Fan, Flame, Sofa, Trees, Zap, type LucideIcon } from "lucide-react";
import type { IntakeServices, ProjectIntake } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Section } from "../fields";
import { useWizard } from "../context";

const SERVICES: { key: keyof IntakeServices; label: string; description: string; icon: LucideIcon }[] = [
  { key: "electrical", label: "Electrical", description: "Conduits, wiring, switches, DBs, light points and earthing.", icon: Zap },
  { key: "plumbing", label: "Plumbing & sanitary", description: "Water supply, drainage, CP & sanitary fittings, tanks.", icon: Droplets },
  { key: "fire_fighting", label: "Fire fighting", description: "Wet risers, hydrants, sprinklers and fire pumps.", icon: Flame },
  { key: "hvac", label: "HVAC", description: "Air-conditioning provisions, ducting and ventilation.", icon: Fan },
  { key: "external_development", label: "External development", description: "Compound wall, paving, landscaping, external drainage.", icon: Trees },
  { key: "interiors", label: "Furniture & site items", description: "Everything placed from the design library: beds, sofas, wardrobes, kitchen units, gates, paving.", icon: Sofa },
];

export function ServicesStep() {
  return (
    <Section title="Services in scope" description="Included services are estimated as allowances per m² based on building type.">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {SERVICES.map((s) => (
          <ServiceCard key={s.key} serviceKey={s.key} label={s.label} description={s.description} icon={s.icon} />
        ))}
      </div>
    </Section>
  );
}

function ServiceCard({ serviceKey: k, label, description, icon: Icon }: { serviceKey: keyof IntakeServices; label: string; description: string; icon: LucideIcon }) {
  const { control } = useFormContext<ProjectIntake>();
  const { readOnly } = useWizard();
  const { field } = useController({ control, name: `services.${k}` });
  const on = !!field.value;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={readOnly}
      onClick={() => field.onChange(!on)}
      className={cn(
        "group flex items-start gap-3 rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        on ? "border-primary bg-primary-soft/40 ring-1 ring-primary/40" : "bg-card hover:border-primary/40 hover:bg-accent/40",
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg transition",
          on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{description}</span>
        <span className={cn("mt-2 inline-block text-[11px] font-medium", on ? "text-primary" : "text-muted-foreground")}>
          {on ? "Included" : "Excluded"}
        </span>
      </span>
      <span
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-md border transition",
          on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card",
        )}
        aria-hidden
      >
        {on && <Check className="size-3" strokeWidth={3} />}
      </span>
    </button>
  );
}
