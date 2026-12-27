import type { FloorPlan, ProjectIntake } from "@/lib/types";

export interface Storey {
  key: string;
  plan: FloorPlan;
  /** Floor level (m) of this storey. */
  z: number;
  /** Floor-to-floor height. */
  ftf: number;
  index: number;
  label: string;
}

/** Expand plans (with `levels` repeats) into storeys with elevations. */
export function storeys(plans: FloorPlan[], intake?: ProjectIntake | null): Storey[] {
  const plinth = intake?.building?.plinth_height ?? 0.45;
  const gf = intake?.building?.ground_floor_height ?? intake?.building?.typical_floor_height ?? 3.0;
  const tf = intake?.building?.typical_floor_height ?? 3.0;
  const out: Storey[] = [];
  let z = plinth;
  plans.forEach((plan) => {
    const n = Math.max(1, plan.levels || 1);
    for (let k = 0; k < n; k++) {
      const ftf = out.length === 0 ? gf : tf;
      out.push({ key: `${plan.id}#${k}`, plan, z, ftf, index: out.length, label: n > 1 ? `${plan.name} (${k + 1}/${n})` : plan.name });
      z += ftf;
    }
  });
  return out;
}
