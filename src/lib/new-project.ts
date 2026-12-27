// What a new project starts with, so that nobody has to type it twice.
import type { ProjectSummary } from "./types";

/** A drawing chosen in the start window, read by the plans page of the new project. */
let drawing: { projectId: string; file: File } | null = null;

export function handOver(projectId: string, file: File) {
  drawing = { projectId, file };
}

export function waitingDrawing(projectId: string): File | null {
  return drawing?.projectId === projectId ? drawing.file : null;
}

export function clearDrawing() {
  drawing = null;
}

/** "ravi_house-GF final.dwg" → "Ravi house GF final" */
export function nameFromFile(file: string): string {
  const s = file.replace(/\.[^.]+$/, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

/** Two projects with one name cannot be told apart in a list: "Home", "Home (2)". */
export function freeName(name: string, list: Pick<ProjectSummary, "name">[] | undefined): string {
  const used = new Set((list ?? []).map((p) => p.name.trim().toLowerCase()));
  if (!used.has(name.trim().toLowerCase())) return name;
  for (let n = 2; ; n++) if (!used.has(`${name.trim()} (${n})`.toLowerCase())) return `${name.trim()} (${n})`;
}
