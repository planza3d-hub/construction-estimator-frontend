import { WORK_HEADS } from "@/lib/types";
import { humanize } from "@/lib/utils";

const TITLES: Record<string, string> = {
  earthwork: "Earthwork",
  foundation: "Foundation",
  rcc_frame: "RCC frame",
  masonry: "Masonry",
  plaster: "Plaster",
  flooring: "Flooring",
  waterproofing: "Waterproofing",
  doors_windows: "Doors & windows",
  painting: "Painting",
  electrical: "Electrical",
  plumbing: "Plumbing",
  interiors: "Furniture & interiors",
  external_works: "External works",
  miscellaneous: "Miscellaneous",
};

export function workHeadTitle(head: string, fallback?: string | null): string {
  return fallback || TITLES[head] || humanize(head);
}

export function workHeadOrder(head: string): number {
  const i = (WORK_HEADS as readonly string[]).indexOf(head);
  return i === -1 ? WORK_HEADS.length : i;
}
