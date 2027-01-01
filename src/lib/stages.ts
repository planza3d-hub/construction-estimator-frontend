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
  if (p.status === "archived") return null;
  const site = sites.get(p.id);
  // The API rounds average progress. A stage can still be open at 100%.
  if (site) return site.progress >= 100 && !site.stage ? "done" : "site";
  if (p.status === "approved") return "agreed";
  return p.latest_estimate_at || p.latest_total != null ? "priced" : "drawing";
}

export function projectPrice(p: ProjectSummary) {
  if (p.latest_total == null || String(p.latest_total).trim() === "") return null;
  const price = Number(p.latest_total);
  return Number.isFinite(price) ? price : null;
}

export function projectArea(p: ProjectSummary) {
  const area = p.latest_built_up_area_sqft;
  return area && Number.isFinite(area) && area > 0 ? area : null;
}

export const SCOPES = {
  current: "Current projects",
  valued: "Projects with estimates",
  measured: "Estimates with built-up area",
};
export type ProjectScope = keyof typeof SCOPES;

export function projectScope(value: string | null, includeCosts: boolean): ProjectScope | null {
  if (value === "current") return value;
  return includeCosts && (value === "measured" || value === "valued") ? value : null;
}

export function inScope(p: ProjectSummary, scope: ProjectScope) {
  if (p.status === "archived") return false;
  if (scope === "current") return true;
  return projectPrice(p) !== null && (scope === "valued" || projectArea(p) !== null);
}

// A failed refresh can leave the last successful list in the query cache.
// An empty workspace needs a successful response, and lost access wins over cached data.
export function portfolioState(status: "pending" | "error" | "success", active: number, errorStatus?: number) {
  if (status === "pending") return "loading";
  if (status === "success") return active ? "ready" : "empty";
  if (errorStatus === 401 || errorStatus === 403) return "denied";
  return active ? "stale" : "unavailable";
}

// A project without a measured area still contributes to portfolio value.
// Only include the same set of estimates in both halves of the unit rate.
export function portfolio(projects: ProjectSummary[], sites: SiteRow[], includeCosts: boolean) {
  const bySite = new Map(sites.map(site => [site.project_id, site]));
  const groups: Record<Step, ProjectSummary[]> = { drawing: [], priced: [], agreed: [], site: [], done: [] };
  const current: ProjectSummary[] = [];
  const runningSites: SiteRow[] = [];
  let total = 0, valued = 0, measured = 0, area = 0, matched = 0;
  for (const project of projects) {
    const step = stepOf(project, bySite);
    if (!step) continue;
    current.push(project);
    groups[step].push(project);
    const site = bySite.get(project.id);
    if (step === "site" && site) runningSites.push(site);
    const price = includeCosts ? projectPrice(project) : null;
    if (price === null) continue;
    total += price;
    valued++;
    const sqft = projectArea(project);
    if (sqft !== null) {
      measured += price;
      area += sqft;
      matched++;
    }
  }
  current.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return { current, groups, bySite, runningSites, total: valued ? total : null, valued, rate: area ? measured / area : null, area, matched };
}
