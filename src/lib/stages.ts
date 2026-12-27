// Where a project stands on the way from the drawing to the keys.
import type { ProjectSummary } from "./types";
import type { SiteRow } from "./works/types";

export type Step = "drawing" | "priced" | "agreed" | "site" | "done";
export const STEPS: { step: Step; label: string; text: string }[] = [
  { step: "drawing", label: "Drawing", text: "Plans in work" },
  { step: "priced", label: "Priced", text: "With the customer" },
  { step: "agreed", label: "Agreed", text: "Ready to start" },
  { step: "site", label: "On site", text: "Being built" },
  { step: "done", label: "Handed over", text: "All stages finished" },
];
export const isStep = (v: string | null): v is Step => STEPS.some((s) => s.step === v);

/** null for archived projects. */
export function stepOf(p: ProjectSummary, sites: Map<string, SiteRow>): Step | null {
  const site = sites.get(p.id);
  if (site) return site.progress >= 100 ? "done" : "site";
  if (p.status === "archived") return null;
  if (p.status === "approved") return "agreed";
  return p.latest_total ? "priced" : "drawing";
}
