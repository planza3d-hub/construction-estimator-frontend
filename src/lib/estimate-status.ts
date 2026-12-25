import type { EstimateSummary, Project } from "./types";

/** True when the plans or requirements were changed after this BOQ was calculated. */
export function isOutdated(project: Project | undefined, latest: EstimateSummary | null | undefined): boolean {
  return !!project && !!latest && Date.parse(project.updated_at) > Date.parse(latest.created_at);
}
