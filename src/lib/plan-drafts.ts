// Keeps work that couldn't be saved (server down, signed out, floor deleted
// elsewhere) in this browser until it is saved or thrown away.
import type { FloorPlan } from "./types";

export interface PlanDraft {
  at: number;
  plan: FloorPlan;
}

const key = (planId: string) => `ce.draft.${planId}`;

export const planDrafts = {
  get(planId: string): PlanDraft | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(key(planId));
      return raw ? (JSON.parse(raw) as PlanDraft) : null;
    } catch {
      return null;
    }
  },
  /** False when the browser has no room left. */
  put(plan: FloorPlan): boolean {
    try {
      window.localStorage.setItem(key(plan.id), JSON.stringify({ at: Date.now(), plan } satisfies PlanDraft));
      return true;
    } catch {
      return false;
    }
  },
  clear(planId: string): void {
    try {
      window.localStorage.removeItem(key(planId));
    } catch {
      /* storage blocked: nothing was kept either */
    }
  },
};
