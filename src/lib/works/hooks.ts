"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { useProject } from "@/hooks/queries";
import type { ComboItem } from "@/components/ui/combobox";
import { works } from "./api";

const key = (...k: string[]) => ["works", ...k];

export const useSites = ({ live = false }: { live?: boolean } = {}) => useQuery({ queryKey: key("sites"), queryFn: works.sites, refetchInterval: live ? 30_000 : false });
export const useSite = (id: string) => useQuery({ queryKey: key("site", id), queryFn: () => works.site(id), enabled: !!id });
export const usePhotos = (id: string) => useQuery({ queryKey: key("photos", id), queryFn: () => works.photos(id) });
export const useDocuments = (id: string, enabled: boolean) => useQuery({ queryKey: key("documents", id), queryFn: () => works.documents(id), enabled });
export const usePayments = (id: string, enabled = true) => useQuery({ queryKey: key("payments", id), queryFn: () => works.payments(id), enabled });
export const useChanges = (id: string) => useQuery({ queryKey: key("changes", id), queryFn: () => works.changes(id), refetchInterval: 30_000 });
export const useParties = () => useQuery({ queryKey: key("parties"), queryFn: works.parties });
export const useOrders = (id: string) => useQuery({ queryKey: key("orders", id), queryFn: () => works.orders(id) });
export const useOrder = (id: string | null) => useQuery({ queryKey: key("order", id ?? ""), queryFn: () => works.order(id!), enabled: !!id });
export const useLists = () => useQuery({ queryKey: key("lists"), queryFn: works.lists, staleTime: Infinity });
export const useChecks = (id: string) => useQuery({ queryKey: key("checks", id), queryFn: () => works.checks(id) });
export const useDefects = (id: string) => useQuery({ queryKey: key("defects", id), queryFn: () => works.defects(id) });

/** A change that says how it went and brings the pages up to date. */
export function useDo<A, R>(fn: (a: A) => Promise<R>, opts: { done?: string | ((r: R, a: A) => string | null); then?: (r: R, a: A) => void; failed?: (e: unknown, a: A) => boolean } = {}) {
  const q = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, a) => {
      const text = typeof opts.done === "function" ? opts.done(r, a) : opts.done;
      if (text) toast.success(text);
      opts.then?.(r, a);
      return q.invalidateQueries({ queryKey: ["works"] });
    },
    onError: (e, a) => {
      if (opts.failed?.(e, a)) return;
      toast.error(errorMessage(e));
    },
  });
}

/** Picture of a stored file, fetched with the user's sign-in. */
export function useFile(id: string | null | undefined) {
  return useQuery({ queryKey: ["files", id ?? ""], queryFn: () => api.files.objectUrl(id!), enabled: !!id, staleTime: Infinity, gcTime: Infinity, retry: false }).data;
}

/** The work in the project's own estimate, to pick from instead of typing. */
export function useBoqItems(project: string, enabled: boolean): (ComboItem & { unit: string; rate: number; quantity: number })[] {
  const latest = useProject(project).data?.latest_estimate?.id;
  const estimate = useQuery({ queryKey: qk.estimate(latest ?? ""), queryFn: () => api.estimates.get(latest!), enabled: enabled && !!latest });
  const boq = estimate.data?.boq;
  return React.useMemo(() => {
    const seen = new Map<string, ComboItem & { unit: string; rate: number; quantity: number }>();
    for (const s of boq ?? [])
      for (const i of s.items) {
        const was = seen.get(i.description);
        if (was) was.quantity += i.quantity;
        else seen.set(i.description, { value: i.description, label: i.description, group: s.title, unit: i.unit, rate: Math.round(Number(i.unit_rate ?? 0) * 100) / 100, quantity: i.quantity });
      }
    return [...seen.values()];
  }, [boq]);
}
