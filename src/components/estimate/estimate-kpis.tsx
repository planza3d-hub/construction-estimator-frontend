import { Building2, HardHat, IndianRupee, Layers, Ruler } from "lucide-react";
import { formatINR, formatINRCompact, formatIndian, toNumber } from "@/lib/format";
import type { Estimate } from "@/lib/types";
import { StatCard } from "@/components/common/stat-card";
import { labourTotal } from "./labour";

export function EstimateKpis({ estimate }: { estimate: Estimate }) {
  const s = estimate.summary;
  const planCount = estimate.by_floor.filter((f) => f.plan_id).length;
  const labour = labourTotal(s);
  const material = toNumber(s.material_cost) ?? 0;
  const labourShare = material + labour > 0 ? (labour / (material + labour)) * 100 : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard
        hero
        label="Grand total"
        icon={<IndianRupee />}
        value={<span title={formatINR(s.grand_total)}>{formatINRCompact(s.grand_total)}</span>}
        sub={formatINR(s.grand_total)}
        className="ring-1 ring-primary/15"
      />
      <StatCard
        label="Cost per sqft"
        icon={<Ruler />}
        value={formatINR(s.cost_per_sqft)}
        sub={`${formatINR(s.cost_per_m2)} per m²`}
      />
      <StatCard
        label="Labour"
        icon={<HardHat />}
        value={s.include_labour ? <span title={formatINR(labour)}>{formatINRCompact(labour)}</span> : "Excluded"}
        sub={
          s.include_labour
            ? `${formatIndian(s.labour_man_days ?? 0, 0)} man-days · ${labourShare.toFixed(0)}% of material + labour`
            : "Material-only estimate"
        }
      />
      <StatCard
        label="Built-up area"
        icon={<Building2 />}
        value={`${formatIndian(s.built_up_area_sqft, 0)} sqft`}
        sub={`${formatIndian(s.built_up_area_m2, 1)} m²`}
      />
      <StatCard
        label="Storeys"
        icon={<Layers />}
        value={formatIndian(s.storeys)}
        sub={`${planCount} floor plan${planCount === 1 ? "" : "s"}`}
      />
    </div>
  );
}
