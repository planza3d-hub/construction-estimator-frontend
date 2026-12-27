"use client";
// React-query hooks over the API client. Keys live in lib/query-keys.ts.
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import type {
  FloorPlan,
  IntakeOptions,
  Option,
  OptionKey,
  Project,
  ProjectIntake,
  ProjectSummary,
  UpdateProjectRequest,
} from "@/lib/types";
import { humanize } from "@/lib/utils";

const DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------- reference

export function useLocations() {
  return useQuery({ queryKey: qk.locations, queryFn: api.reference.locations, staleTime: DAY });
}

export function useIntakeOptions() {
  return useQuery({ queryKey: qk.options, queryFn: api.reference.options, staleTime: DAY });
}

export function useNorms() {
  return useQuery({ queryKey: qk.norms, queryFn: api.reference.norms, staleTime: DAY });
}

export function useResolveLocation(state: string | null | undefined, city: string | null | undefined) {
  return useQuery({
    queryKey: qk.resolve(state ?? "", city ?? ""),
    queryFn: () => api.reference.resolve(state!, city!),
    enabled: !!state && !!city,
    staleTime: DAY,
  });
}

/** Label lookup for any option list; falls back to a humanised value. */
export function useOptionLabel() {
  const { data } = useIntakeOptions();
  return React.useCallback(
    (key: OptionKey | "property_subtype", value: string | null | undefined): string => {
      if (!value) return "—";
      const list = (data?.[key] as Option[] | undefined) ?? [];
      return list.find((o) => o.value === value)?.label ?? humanize(value);
    },
    [data],
  );
}

export function optionList(data: IntakeOptions | undefined, key: OptionKey): Option[] {
  return (data?.[key] as Option[] | undefined) ?? [];
}

// ---------------------------------------------------------------- projects

/** `live`: keeps itself up to date while the page is open. */
export function useProjects({ live = false }: { live?: boolean } = {}) {
  return useQuery({ queryKey: qk.projects.list(), queryFn: api.projects.list, refetchInterval: live ? 30_000 : false, refetchOnWindowFocus: live ? "always" : false });
}

export function useProject(id: string) {
  return useQuery({ queryKey: qk.projects.detail(id), queryFn: () => api.projects.get(id), enabled: !!id });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProjectRequest) => api.projects.update(id, body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: qk.projects.detail(id) });
      const prev = qc.getQueryData<Project>(qk.projects.detail(id));
      if (prev) qc.setQueryData<Project>(qk.projects.detail(id), { ...prev, ...body, client_name: body.client_name ?? prev.client_name });
      return { prev };
    },
    onError: (_e, _b, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.projects.detail(id), ctx.prev);
    },
    onSuccess: (p) => {
      qc.setQueryData(qk.projects.detail(id), p);
      qc.setQueryData<ProjectSummary[]>(qk.projects.list(), (list) =>
        list?.map((s) => (s.id === id ? { ...s, name: p.name, client_name: p.client_name, status: p.status } : s)),
      );
    },
  });
}

export function useSaveIntake(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (intake: ProjectIntake) => api.projects.saveIntake(id, intake),
    onSuccess: (res) => {
      qc.setQueryData(qk.projects.detail(id), res.project);
      qc.invalidateQueries({ queryKey: qk.projects.list() });
    },
  });
}

// ---------------------------------------------------------------- plans

/** `watch`: also look for changes made elsewhere, on coming back to the window and every half minute. */
export function usePlans(projectId: string, { watch = false }: { watch?: boolean } = {}) {
  return useQuery({
    queryKey: qk.projects.plans(projectId),
    queryFn: () => api.plans.list(projectId),
    enabled: !!projectId,
    refetchOnWindowFocus: watch ? "always" : false,
    refetchInterval: watch ? 30_000 : false,
  });
}

export function useSavePlan(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ plan, overwrite }: { plan: FloorPlan; overwrite?: boolean }) => api.plans.update(projectId, plan, { overwrite }),
    onSuccess: (saved) => {
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (list) =>
        list?.map((p) => (p.id === saved.id ? saved : p)),
      );
    },
  });
}

// ---------------------------------------------------------------- estimates

export function useEstimates(projectId: string) {
  return useQuery({
    queryKey: qk.projects.estimates(projectId),
    queryFn: () => api.estimates.list(projectId),
    enabled: !!projectId,
  });
}

export function useEstimate(estimateId: string | null | undefined) {
  return useQuery({
    queryKey: qk.estimate(estimateId ?? ""),
    queryFn: () => api.estimates.get(estimateId!),
    enabled: !!estimateId,
    staleTime: Infinity, // revisions are immutable
  });
}

export function useGenerateEstimate(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label?: string) => api.estimates.generate(projectId, label),
    onSuccess: (est) => {
      qc.setQueryData(qk.estimate(est.id), est);
      qc.invalidateQueries({ queryKey: qk.projects.estimates(projectId) });
      qc.invalidateQueries({ queryKey: qk.projects.detail(projectId) });
      qc.invalidateQueries({ queryKey: qk.projects.list() });
    },
  });
}
