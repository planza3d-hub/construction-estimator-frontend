"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { freeName } from "@/lib/new-project";
import { qk } from "@/lib/query-keys";
import { comboOf, paint } from "@/lib/trends/combos";
import type { LookAsk } from "@/lib/trends/looks";
import { recipeFor, roomsFor, showOf } from "@/lib/trends/showroom";
import type { Days, Place, RoomTrend, TrendDesign } from "@/lib/trends/types";
import { applyDesign, tidyDesign } from "@/lib/design/room-design";
import type { FloorPlan, ProjectSummary } from "@/lib/types";

export function usePulse(days: Days) {
  return useQuery({
    queryKey: qk.trends.pulse(days),
    queryFn: () => api.trends.pulse(days),
    staleTime: 5 * 60_000,
    retry: 1,
    // the first round of reading takes a minute; show what is in so far
    refetchInterval: (q) => (q.state.data && (q.state.data.reading || !q.state.data.read_at) ? 6_000 : false),
  });
}

/** The sections with their covers; asked again while new photos are being collected. */
export function useLookRooms(days: Days) {
  return useQuery({ queryKey: qk.trends.rooms(days), queryFn: () => api.trends.rooms(days), staleTime: 10 * 60_000, retry: 1, refetchInterval: (q) => (q.state.data && q.state.data.total < 200 ? 15_000 : false) });
}

/** Real photos, page after page. */
export function useLooks(ask: LookAsk, enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.trends.looks(ask),
    queryFn: ({ pageParam, signal }) => api.trends.looks(ask, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * last.page_size < last.total ? all.length : undefined),
    enabled,
    staleTime: 10 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
}

export function useReadNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.trends.refresh,
    onSuccess: () => {
      toast.success("Reading the magazines", { description: "New articles appear here within a minute or two." });
      setTimeout(() => void qc.invalidateQueries({ queryKey: ["trends", "pulse"] }), 4000);
    },
    onError: (e) => toast.info(errorMessage(e)),
  });
}

/** The very room or house of a design as a project of its own: same sizes, places, pieces and colours. */
export function useExactCopy() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async ({ design, combo }: { design: TrendDesign; combo?: string | null; photo?: string }) => {
      const colours = comboOf(combo);
      const t = colours && design.kind !== "front" ? paint(design, colours) : design;
      const { plans, intake: shown } = showOf(t);
      const [base, list] = await Promise.all([api.reference.defaults("independent_house"), qc.ensureQueryData({ queryKey: qk.projects.list(), queryFn: api.projects.list })]);
      // a company mostly builds in one town: the last one
      const last = [...list].sort((x, y) => y.updated_at.localeCompare(x.updated_at)).find((p) => p.city && p.state_code);
      const { ground_floor_height, typical_floor_height, plinth_height } = shown.building;
      const intake = {
        ...base,
        property: { ...base.property, subtype: "independent_house" as const },
        location: { ...base.location, state_code: last?.state_code ?? base.location.state_code ?? "", city: last?.city ?? base.location.city ?? "" },
        building: { ...base.building, ground_floor_height, typical_floor_height, plinth_height, floors_above_ground: plans.length },
      };
      const project = await api.projects.create({ name: freeName(`${t.name}${colours ? `, ${colours.name}` : ""}`, list), intake });
      try {
        for (const [i, p] of plans.entries()) await api.plans.create(project.id, { ...p, id: "", name: t.kind === "front" ? ["Ground Floor", "First Floor"][i] : t.name });
      } catch (e) {
        // never leave half a copy behind
        await api.projects.remove(project.id).catch(() => undefined);
        throw e;
      }
      return { id: project.id, room: t.kind === "front" ? null : plans[0].rooms[0].id };
    },
    onSuccess: ({ id, room }, { photo }) => {
      void qc.invalidateQueries({ queryKey: qk.projects.all });
      router.push(room ? `/design/${id}?concept=${encodeURIComponent(room)}${photo ? `&photo=${photo}` : ""}` : `/design/${id}?front=1`);
    },
    onError: (e) => toast.error("Couldn't make the copy", { description: errorMessage(e) }),
  });
}

/** The newest project that has a room for this design (a house for a front), so nobody has to search for it. */
export function useFittingHome(kind: TrendDesign["kind"], place: Place | undefined, homes: ProjectSummary[]) {
  const qc = useQueryClient();
  const ids = homes.filter((p) => p.floors).slice(0, 8).map((p) => p.id);
  return useQuery({
    queryKey: ["trends", "home", kind, place ?? "", ids],
    enabled: ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      for (const id of ids) {
        const plans = await qc.fetchQuery({ queryKey: qk.projects.plans(id), queryFn: () => api.plans.list(id), staleTime: 60_000 });
        if (kind === "front" ? plans.some((p) => p.walls.length) : roomsFor(kind, plans, place).length) return id;
      }
      return null;
    },
  });
}

/** A floor, ceiling or paint in one or more rooms of a project, everything else as it was. */
export function usePutInRooms() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async ({ design, combo, project, rooms }: { design: RoomTrend; combo?: string | null; project: string; rooms: string[] }) => {
      const colours = comboOf(combo);
      const t = colours ? paint(design, colours) : design;
      const [plans, home] = await Promise.all([api.plans.list(project), api.projects.get(project)]);
      const b = home.intake?.building;
      const clear = Math.max(2.2, Math.min(b?.ground_floor_height ?? 3, b?.typical_floor_height ?? 3) - (home.intake?.structure?.slab_thickness ?? 0.125));
      const before: FloorPlan[] = [];
      let first: { floor: string; room: string } | null = null;
      for (const plan of plans) {
        let next = plan;
        for (const room of plan.rooms.filter((r) => rooms.includes(`${plan.id}/${r.id}`))) {
          next = applyDesign(next, tidyDesign({ ...recipeFor(t, next, room).recipe, room_id: room.id }), clear).plan;
          first ??= { floor: plan.id, room: room.id };
        }
        if (next === plan) continue;
        await api.plans.update(project, next);
        before.push(plan);
      }
      return { before, first, name: t.name };
    },
    onSuccess: async ({ before, first, name }, { project, rooms }) => {
      const fresh = () => qc.invalidateQueries({ queryKey: qk.projects.plans(project) });
      await fresh();
      if (first) router.push(`/design/${project}?concept=${encodeURIComponent(first.room)}&floor=${first.floor}`);
      toast.success(`${name} is in ${rooms.length === 1 ? "the room" : `${rooms.length} rooms`}`, {
        duration: 30_000,
        action: {
          label: "Undo",
          onClick: () =>
            void Promise.all(before.map((p) => api.plans.update(project, p, { overwrite: true })))
              .then(fresh)
              .catch((e) => toast.error("Couldn't undo", { description: errorMessage(e) })),
        },
      });
    },
    onError: (e) => toast.error("Couldn't put it in", { description: errorMessage(e) }),
  });
}

const KEY = "ce.trends.saved";
const subs = new Set<() => void>();
let cache: { raw: string | null; list: string[] } = { raw: null, list: [] };
const read = () => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cache.raw) {
    let list: string[] = [];
    try {
      const v: unknown = JSON.parse(raw ?? "[]");
      if (Array.isArray(v)) list = v.filter((x): x is string => typeof x === "string");
    } catch {}
    cache = { raw, list };
  }
  return cache.list;
};
const NONE: string[] = [];

/** Designs marked with a heart, kept in this browser. */
export function useSaved() {
  const saved = React.useSyncExternalStore(
    (f) => {
      subs.add(f);
      window.addEventListener("storage", f);
      return () => {
        subs.delete(f);
        window.removeEventListener("storage", f);
      };
    },
    read,
    () => NONE,
  );
  const toggle = (id: string) => {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    subs.forEach((f) => f());
  };
  return { saved, toggle };
}
